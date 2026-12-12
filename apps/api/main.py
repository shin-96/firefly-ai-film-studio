from typing import Literal
import asyncio
import hashlib
import hmac
import io
import json
import secrets
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles

from backend import (
    handoffs,
    exports,
    imports,
    inbox,
    local_director,
    media,
    optimizer,
    references,
    storage,
    storyboard,
)
from backend.core.config import ORIGINS, ROOT, TOKEN, managed_path
from backend.database import Session, Setting, TaskRecord, Version, get_setting, put_setting
from backend.projects import (
    create_project,
    list_projects,
    read_project,
    recover_tasks,
    save_project,
    upgrade_model_choices,
)
from backend.prompt_engine import LENSES, MOVEMENTS, SHOT_TYPES, compile_prompt, continuity
from backend.providers import ManualProvider, generation_estimate, project_cost, registry
from backend.sample import sample_project
from backend.schemas import Clip, Model, Project, SaveRequest, Shot, uid

pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="studio-local")


def migrate():
    from alembic import command
    from alembic.config import Config

    config = Config(str(ROOT / "alembic.ini"))
    command.upgrade(config, "head")


@asynccontextmanager
async def lifespan(_):
    migrate()
    recover_tasks()
    if not list_projects():
        create_project(sample_project())
    yield


def authenticated(authorization: str = Header(default="")):
    if not hmac.compare_digest(authorization, f"Bearer {TOKEN}"):
        raise HTTPException(401, "Kết nối cục bộ chưa được xác thực. Hãy tải lại ứng dụng.")


app = FastAPI(title="Firefly AI Film Studio", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(ORIGINS),
    allow_origin_regex=r"chrome-extension://[a-p]{32}",
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])


@app.exception_handler(ValueError)
async def invalid_value(_, error):
    return JSONResponse(status_code=422, content={"detail": str(error)})


@app.get("/api/health")
def health():
    import os

    return {
        "instance": os.environ.get("FIREFLY_INSTANCE"),
        "status": "ok",
        "version": "0.1.0",
        "ffmpeg": bool(shutil.which("ffmpeg")),
        "local_only": True,
    }


@app.get("/api/bootstrap")
def bootstrap(request: Request):
    origin = request.headers.get("origin")
    if origin not in ORIGINS and request.headers.get("sec-fetch-site") != "same-origin":
        raise HTTPException(403, "Mở studio từ localhost để kết nối")
    if origin and origin not in ORIGINS:
        raise HTTPException(403, "Nguồn kết nối không được phép")
    return JSONResponse({"token": TOKEN}, headers={"Cache-Control": "no-store"})


auth = [Depends(authenticated)]
app.include_router(handoffs.router, dependencies=auth)
app.include_router(inbox.router, dependencies=auth)
app.include_router(local_director.router, dependencies=auth)
app.include_router(optimizer.router, dependencies=auth)
app.include_router(storyboard.router, dependencies=auth)
app.include_router(references.router, dependencies=auth)


@app.get("/api/projects", dependencies=auth)
def projects():
    return list_projects()


@app.post("/api/projects", dependencies=auth)
def new_project(project: Project, template_id: str | None = None):
    if template_id:
        source = Project.model_validate(read_project(template_id)["project"])
        for field in (
            "genre",
            "visual_style",
            "language",
            "aspect_ratio",
            "resolution",
            "fps",
            "target_duration",
            "budget",
            "reserve_percent",
            "prompt_blocks",
            "characters",
            "environments",
            "props",
        ):
            setattr(project, field, getattr(source, field))
        for record in [*project.characters, *project.environments, *project.props]:
            record.master_asset_id = None
            record.reference_ids = []
            record.reference_labels = {}
            record.version = 1
    if project.assets:
        raise ValueError("Nhập media qua thư viện hoặc gói ZIP")
    return create_project(project)


@app.get("/api/projects/{project_id}", dependencies=auth)
def project(project_id: str):
    return read_project(project_id)


@app.put("/api/projects/{project_id}", dependencies=auth)
def update_project(project_id: str, payload: SaveRequest):
    if payload.project.id != project_id:
        raise ValueError("Project ID mismatch")
    old = read_project(project_id)["project"]
    old_assets = {a["id"]: a for a in old["assets"]}
    for asset in payload.project.assets:
        if asset.id not in old_assets or any(
            getattr(asset, k) != old_assets[asset.id][k]
            for k in ["path", "sha256", "size", "media_type", "metadata"]
        ):
            raise ValueError("Chỉ nhập tài sản qua thư viện")
    payload.project.actual_credits = old["actual_credits"]
    return save_project(payload.project, payload.revision)


@app.post("/api/projects/{project_id}/duplicate", dependencies=auth)
def duplicate(project_id: str):
    p = Project.model_validate(read_project(project_id)["project"])
    p.id = uid()
    p.name += " — bản sao"
    p.archived = False
    # Independent metadata; immutable assets may safely share original managed files.
    return create_project(p)


@app.delete("/api/projects/{project_id}", dependencies=auth)
def archive_project(project_id: str):
    state = read_project(project_id)
    p = Project.model_validate(state["project"])
    p.archived = True
    return save_project(p, state["revision"])


@app.get("/api/projects/{project_id}/versions", dependencies=auth)
def versions(project_id: str):
    with Session() as db:
        return [
            {"id": v.id, "revision": v.revision, "created_at": v.created_at.isoformat()}
            for v in db.scalars(
                select(Version)
                .where(Version.project_id == project_id)
                .order_by(Version.revision.desc())
                .limit(100)
            )
        ]


@app.post("/api/projects/{project_id}/versions/{version_id}/restore", dependencies=auth)
def restore_version(project_id: str, version_id: str):
    with Session() as db:
        version = db.get(Version, version_id)
        if not version or version.project_id != project_id:
            raise HTTPException(404, "Không tìm thấy phiên bản")
        current = read_project(project_id)
        p = Project.model_validate(upgrade_model_choices(version.document))
        old = Project.model_validate(current["project"])
        approved = {a.id: a for a in old.assets if a.approved}
        p.assets = [approved.get(a.id, a) for a in p.assets]
        restored_ids = {a.id for a in p.assets}
        restored_shots = {s.id for s in p.shots}
        p.assets += [a for a in old.assets if a.id not in restored_ids]
        historical_owner = {a["id"]: a.get("shot_id") for a in version.document["assets"]}
        for asset in p.assets:
            owner = historical_owner.get(asset.id, asset.shot_id)
            asset.shot_id = owner if owner in restored_shots else None
        p.actual_credits = old.actual_credits
        return save_project(p, current["revision"])


@app.get("/api/cameras", dependencies=auth)
def cameras():
    return {"shots": SHOT_TYPES, "movements": MOVEMENTS, "lenses": LENSES}


@app.get("/api/projects/{project_id}/prompts/{shot_id}", dependencies=auth)
def prompts(project_id: str, shot_id: str):
    p = Project.model_validate(read_project(project_id)["project"])
    s = next((s for s in p.shots if s.id == shot_id), None)
    if not s:
        raise HTTPException(404, "Không tìm thấy phân cảnh")
    return compile_prompt(p, s)


@app.post("/api/projects/{project_id}/compile", dependencies=auth)
def compile_all(project_id: str):
    state = read_project(project_id)
    p = Project.model_validate(state["project"])
    for shot in p.shots:
        prompts = compile_prompt(p, shot)
        shot.image_prompt, shot.video_prompt = prompts["image"], prompts["video"]
        if shot.status == "draft":
            shot.status = "prompt_ready"
    return save_project(p, state["revision"])


@app.get("/api/projects/{project_id}/continuity", dependencies=auth)
def continuity_check(project_id: str):
    return continuity(Project.model_validate(read_project(project_id)["project"]))


@app.get("/api/models", dependencies=auth)
def models():
    return registry()


@app.put("/api/models", dependencies=auth)
def update_models(models: list[Model]):
    if len({m.id for m in models}) != len(models):
        raise ValueError("Duplicate model IDs")
    put_setting("models", [m.model_dump() for m in models])
    return models


@app.get("/api/providers", dependencies=auth)
def providers():
    return [
        {
            "id": "firefly-manual",
            "name": "Adobe Firefly · thủ công",
            "capabilities": ManualProvider.capabilities,
        },
        {
            "id": "adobe-official-image",
            "name": "Adobe Firefly Services Image API",
            "configured": False,
            "capabilities": {"submitGeneration": False},
            "reason": "Chưa triển khai adapter; cần thông tin xác thực API riêng.",
        },
        {
            "id": "adobe-official-video",
            "name": "Adobe Audio/Video API",
            "configured": False,
            "capabilities": {"submitGeneration": False},
            "reason": "Chưa triển khai adapter; cần quyền Adobe Developer Console.",
        },
    ]


@app.get("/api/projects/{project_id}/cost", dependencies=auth)
def costs(project_id: str):
    return project_cost(Project.model_validate(read_project(project_id)["project"]))


class QueueRequest(BaseModel):
    previous_task_id: str | None = Field(default=None, max_length=100)
    shot_ids: list[str] = Field(max_length=5000)
    kind: str = Field(default="video", pattern="^(image|video)$")


@app.post("/api/projects/{project_id}/queue", dependencies=auth)
def enqueue(project_id: str, request: QueueRequest):
    result = []
    known_pending = 0
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        p = Project.model_validate(read_project(project_id)["project"])
        models = registry()
        by_id = {m.id: m for m in models if m.kind == request.kind}
        for task in db.scalars(select(TaskRecord).where(TaskRecord.project_id == project_id)):
            if task.status not in {"completed", "cancelled", "failed"}:
                known_pending += task.payload.get("estimated_credits") or 0
        spendable = max(0, p.budget * (1 - p.reserve_percent / 100) - p.actual_credits) - known_pending
        previous = None
        if request.previous_task_id:
            previous = db.get(TaskRecord, request.previous_task_id)
            if (
                not previous
                or previous.project_id != project_id
                or previous.payload.get("kind") != request.kind
                or request.shot_ids != [previous.shot_id]
                or previous.payload.get("provider") != "firefly-manual"
                or previous.status not in {"completed", "failed", "cancelled"}
            ):
                raise HTTPException(409, "Chỉ tạo lượt tiếp theo sau khi lượt trước đã kết thúc.")
        by_shot = {s.id: s for s in p.shots}
        for shot_id in dict.fromkeys(request.shot_ids):
            shot = by_shot.get(shot_id)
            if not shot:
                raise ValueError("Unknown shot")
            prompts = compile_prompt(p, shot)
            prompt = shot.image_prompt if request.kind == "image" else shot.video_prompt
            prompt = prompt or prompts[request.kind]
            model_id = shot.image_model_id if request.kind == "image" else shot.model_id
            key = hashlib.sha256(
                f"{project_id}:{shot_id}:{request.kind}:{model_id}:{prompt}".encode()
            ).hexdigest()
            legacy_key = key
            settings = {
                "resolution": shot.resolution,
                "aspect_ratio": p.aspect_ratio,
                "seed": shot.seed,
                "references": prompts["references"],
            }
            if request.kind == "video":
                settings.update(
                    duration=shot.duration,
                    first_frame_id=shot.first_frame_id,
                    last_frame_id=shot.last_frame_id,
                )
            key = hashlib.sha256((legacy_key + json.dumps(settings, sort_keys=True)).encode()).hexdigest()
            if previous:
                key = hashlib.sha256(f"next-take:{previous.id}".encode()).hexdigest()
            existing = db.scalar(select(TaskRecord).where(TaskRecord.key == key))
            if not existing and not previous:
                # Old tasks lack a configuration snapshot. Retain their original idempotency guarantee.
                existing = db.scalar(select(TaskRecord).where(TaskRecord.key == legacy_key))
            if existing:
                result.append(existing.id)
                continue
            model = by_id.get(model_id)
            cost = generation_estimate(model, shot.duration)["credits"] if model else None
            if cost is not None and cost > round(spendable, 6):
                raise HTTPException(409, "Ước tính vượt ngân sách khả dụng sau khoản dự phòng.")
            if cost is not None:
                spendable -= cost
            errors = ManualProvider().validate(p, shot, request.kind, models)
            task_id = uid()
            db.add(
                TaskRecord(
                    id=task_id,
                    key=key,
                    project_id=project_id,
                    shot_id=shot_id,
                    status="waiting_for_approval" if errors or cost is None else "waiting_for_provider",
                    payload={
                        "kind": request.kind,
                        "model_id": model_id,
                        "prompt": prompt,
                        "settings": settings,
                        "model_name": model.name if model else model_id,
                        "generation_duration": min(
                            (d for d in model.durations if d >= shot.duration), default=None
                        )
                        if model and request.kind == "video"
                        else None,
                        "title": shot.title,
                        "scene_id": shot.scene_id,
                        "estimated_credits": cost,
                        "warnings": errors,
                        "provider": "firefly-manual",
                        "progress": 0,
                        "attempts": 1,
                        "version": previous.payload.get("version", 1) + 1 if previous else 1,
                        "previous_task_id": request.previous_task_id,
                    },
                )
            )
            db.flush()
            result.append(task_id)
    return {"task_ids": result, "message": "Tác vụ thủ công chờ bạn thực hiện trên Firefly và nhập kết quả."}


@app.get("/api/tasks", dependencies=auth)
def tasks(project_id: str | None = None):
    with Session() as db:
        query = select(TaskRecord).order_by(TaskRecord.created_at.desc())
        if project_id:
            query = query.where(TaskRecord.project_id == project_id)
        return [
            {
                "id": t.id,
                "project_id": t.project_id,
                "shot_id": t.shot_id,
                "status": t.status,
                "created_at": t.created_at.isoformat(),
                **t.payload,
            }
            for t in db.scalars(query)
        ]


@app.post("/api/tasks/{task_id}/actions/{action}", dependencies=auth)
def task_action(task_id: str, action: str):
    if action == "retry":
        with Session() as db:
            previous = db.get(TaskRecord, task_id)
            if not previous:
                raise HTTPException(404, "Tác vụ không tồn tại")
            if previous.status != "failed" or previous.payload.get("provider") != "firefly-manual":
                raise HTTPException(409, "Chỉ thử lại lượt đã xác nhận thất bại.")
            project_id, shot_id, kind = previous.project_id, previous.shot_id, previous.payload["kind"]
        result = enqueue(project_id, QueueRequest(shot_ids=[shot_id], kind=kind, previous_task_id=task_id))
        with Session() as db:
            next_task = db.get(TaskRecord, result["task_ids"][0])
            return {"status": next_task.status, "task_id": next_task.id}
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        task = db.get(TaskRecord, task_id)
        if not task:
            raise HTTPException(404, "Tác vụ không tồn tại")
        if action not in {"pause", "resume", "cancel", "approve"}:
            raise ValueError("Unsupported task action")
        if task.payload.get("provider") != "firefly-manual":
            raise HTTPException(
                409, "Tác vụ cục bộ không hỗ trợ điều khiển; chờ kết quả hoặc kiểm tra sau khởi động lại."
            )
        allowed = {
            "pause": {"waiting_for_provider", "waiting_for_approval"},
            "resume": {"paused"},
            "cancel": {
                "waiting_for_provider",
                "waiting_for_approval",
                "paused",
                "failed",
                "unknown",
                "running",
            },
            "approve": {"waiting_for_approval"},
        }
        if task.status not in allowed[action]:
            raise HTTPException(409, "Thao tác không phù hợp với trạng thái tác vụ.")
        if action == "pause":
            task.payload = {**task.payload, "paused_from": task.status}
            task.status = "paused"
        elif action == "resume":
            task.status = task.payload.get("paused_from", "waiting_for_approval")
        elif action == "cancel":
            task.status = "cancelled"
        else:
            task.status = "waiting_for_provider"
        return {"status": task.status}


class CompleteRequest(BaseModel):
    asset_id: str
    actual_credits: float | None = Field(default=None, ge=0, allow_inf_nan=False)


@app.post("/api/tasks/{task_id}/result", dependencies=auth)
def complete_task(task_id: str, request: CompleteRequest):
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        task = db.get(TaskRecord, task_id)
        if not task:
            raise HTTPException(404, "Tác vụ không tồn tại")
        if (
            task.status in {"completed", "cancelled", "failed"}
            or task.payload.get("provider") != "firefly-manual"
        ):
            raise HTTPException(409, "Tác vụ đã kết thúc")
        state = read_project(task.project_id)
        p = Project.model_validate(state["project"])
        asset = next((a for a in p.assets if a.id == request.asset_id), None)
        if handoffs.requires_predecessor(db, task):
            raise HTTPException(409, "Hãy hoàn tất tác vụ phụ thuộc trước.")
        if (
            not asset
            or asset.shot_id not in {None, task.shot_id}
            or asset.media_type != task.payload.get("kind")
        ):
            raise ValueError("Chọn tài sản đúng loại được nhập cho phân cảnh này")
        if not storage.asset_path(asset.path).is_file():
            raise ValueError("Thiếu tệp kết quả. Liên kết lại tệp trước khi ghi credit.")
        # Project save and task completion must share one SQLite transaction.
        from backend.database import ProjectRecord, now

        row = db.get(ProjectRecord, p.id)
        if row.revision != state["revision"]:
            raise HTTPException(409, "Dự án vừa thay đổi")
        p.actual_credits += request.actual_credits or 0
        shot = next((s for s in p.shots if s.id == task.shot_id), None)
        if not shot:
            raise HTTPException(409, "Không còn phân cảnh cho tác vụ này.")
        if asset.shot_id is None:
            asset.shot_id = task.shot_id
            if asset.id not in shot.asset_ids:
                shot.asset_ids.append(asset.id)
        shot.status = "image_review" if asset.media_type == "image" else "video_review"
        db.add(Version(id=uid(), project_id=p.id, revision=row.revision, document=row.document))
        row.document, row.revision, row.updated_at = p.model_dump(mode="json"), row.revision + 1, now()
        task.status = "completed"
        task.payload = {
            **task.payload,
            "asset_id": asset.id,
            "actual_credits": request.actual_credits,
            "completed_at": now().isoformat(),
            "progress": 100,
        }
    return read_project(p.id)


async def upload_bytes(file: UploadFile, limit=200 * 1024 * 1024):
    result = bytearray()
    while chunk := await file.read(1024 * 1024):
        result.extend(chunk)
        if len(result) > limit:
            raise HTTPException(413, "Tệp quá lớn (giới hạn 200 MB mỗi lần nhập)")
    return bytes(result)


@app.post("/api/import/spreadsheet", dependencies=auth)
async def import_spreadsheet(file: UploadFile, mapping: str = Form("{}")):
    if not (file.filename or "").lower().endswith((".xlsx", ".csv")):
        raise ValueError("Dùng XLSX hoặc CSV")
    return imports.spreadsheet(
        await upload_bytes(file, 20 * 1024 * 1024), file.filename, json.loads(mapping) or None
    )


@app.post("/api/import/script", dependencies=auth)
async def import_script(file: UploadFile):
    data = await upload_bytes(file, 20 * 1024 * 1024)
    if (file.filename or "").lower().endswith(".docx"):
        with imports.safe_archive(data) as archive:
            if "word/document.xml" not in archive.namelist():
                raise ValueError("Tệp không có tài liệu Word.")
        from docx import Document

        try:
            document = Document(io.BytesIO(data))
        except (ValueError, KeyError, OSError, SyntaxError) as exc:
            raise ValueError("Không đọc được cấu trúc DOCX.") from exc
        text = "\n".join(p.text for p in document.paragraphs)
    else:
        text = data.decode("utf-8-sig")
    return {"text": text}


@app.post("/api/import/subtitles", dependencies=auth)
async def import_subtitles(file: UploadFile):
    return imports.parse_srt((await upload_bytes(file, 5 * 1024 * 1024)).decode("utf-8-sig"))


class DirectorRequest(BaseModel):
    text: str = Field(max_length=2_000_000)


@app.post("/api/director/instruction", dependencies=auth)
def director_instruction(request: DirectorRequest):
    return {
        "instruction": imports.director_instruction(request.text),
        "shot_schema": Shot.model_json_schema(),
    }


@app.post("/api/director/validate", dependencies=auth)
def director_validate(request: DirectorRequest):
    return {"shots": imports.director_import(request.text)}


@app.post("/api/projects/import", dependencies=auth)
async def import_project(file: UploadFile):
    data = await upload_bytes(file)
    created_paths = []
    try:
        if (file.filename or "").lower().endswith(".zip"):
            with imports.safe_archive(data) as archive:
                if "project.json" not in archive.namelist():
                    raise ValueError("Gói ZIP thiếu project.json")
                p = Project.model_validate(upgrade_model_choices(json.loads(archive.read("project.json"))))
                p.id = uid()
                for i, asset in enumerate(p.assets):
                    if asset.path not in archive.namelist():
                        raise ValueError(f"Gói ZIP thiếu tài sản: {asset.name}")
                    content = archive.read(asset.path)
                    if len(content) != asset.size or hashlib.sha256(content).hexdigest() != asset.sha256:
                        raise ValueError("Asset checksum or size mismatch")
                    saved = media.ingest(content, asset.name, p.id, asset.shot_id, asset.category)
                    created_paths.append(storage.asset_path(saved.path))
                    p.assets[i] = asset.model_copy(
                        update={
                            "path": saved.path,
                            "metadata": saved.metadata,
                            "media_type": saved.media_type,
                        }
                    )
        else:
            p = Project.model_validate(upgrade_model_choices(json.loads(data)))
            p.id = uid()
            if p.assets:
                raise ValueError("Dự án có media cần dùng gói ZIP để khôi phục")
        return create_project(p)
    except Exception:
        for path in created_paths:
            path.unlink(missing_ok=True)
        raise


@app.post("/api/projects/{project_id}/assets", dependencies=auth)
async def import_asset(
    project_id: str, file: UploadFile, shot_id: str | None = Form(None), category: str = Form("reference")
):
    state = read_project(project_id)
    return media.attach(state, await upload_bytes(file), file.filename or "asset", shot_id, category)


@app.post("/api/tasks/{task_id}/import-file", dependencies=auth)
async def import_firefly_download(task_id: str, file: UploadFile):
    with Session() as db:
        task = db.get(TaskRecord, task_id)
        if (
            not task
            or task.payload.get("provider") != "firefly-manual"
            or task.status in {"failed", "cancelled", "completed"}
        ):
            raise HTTPException(409, "Chọn lượt Firefly đang chờ kết quả.")
        project_id, shot_id, kind = task.project_id, task.shot_id, task.payload["kind"]
    imported = media.attach(
        read_project(project_id),
        await upload_bytes(file),
        file.filename or "download",
        shot_id,
        "firefly-download",
        expected_kind=kind,
    )
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        task=db.get(TaskRecord,task_id)
        if not task or task.status in {"failed","cancelled","completed"}:
            raise HTTPException(409,"Lượt đã kết thúc trong khi nhập. Tệp đã được giữ trong Thư viện.")
        task.payload = {**task.payload, "candidate_asset_id": imported["asset"].id}
    return imported


@app.get("/api/projects/{project_id}/assets/{asset_id}/thumbnail", dependencies=auth)
def firefly_thumbnail(project_id: str, asset_id: str):
    import base64
    from PIL import Image

    asset = find_asset(project_id, asset_id)
    path = storage.asset_path(asset.path)
    if not path.is_file() or asset.media_type not in {"image", "video"}:
        raise ValueError("Thiếu tệp ảnh hoặc video để xem trước.")
    source = io.BytesIO(media.frame(path, 0)) if asset.media_type == "video" else path
    with Image.open(source) as image:
        image.thumbnail((320, 180))
        output = io.BytesIO()
        image.convert("RGB").save(output, format="JPEG")
    return {"src": "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode("ascii")}


def find_asset(project_id, asset_id):
    p = Project.model_validate(read_project(project_id)["project"])
    asset = next((a for a in p.assets if a.id == asset_id), None)
    if not asset:
        raise HTTPException(404, "Không tìm thấy tài sản")
    return asset


@app.get("/api/projects/{project_id}/media-folder", dependencies=auth)
def current_media_folder(project_id: str):
    read_project(project_id)
    volume = get_setting(f"project-volume:{project_id}", None)
    return {"directory": get_setting(f"volume:{volume}", None) if volume else None}


@app.post("/api/projects/{project_id}/media-folder", dependencies=auth)
def choose_media_folder(project_id: str):
    read_project(project_id)
    parent = storage.pick_directory()
    return {"directory": storage.bind_directory(project_id, parent) if parent else None}


@app.get("/api/projects/{project_id}/missing-assets", dependencies=auth)
def missing_assets(project_id: str):
    assets = read_project(project_id)["project"]["assets"]
    missing = []
    for a in assets:
        try:
            present = storage.asset_path(a["path"]).is_file()
        except (ValueError, OSError):
            present = False
        if not present:
            missing.append(a["id"])
    return missing


@app.post("/api/projects/{project_id}/assets/{asset_id}/relink", dependencies=auth)
async def relink_asset(project_id: str, asset_id: str, file: UploadFile):
    asset = find_asset(project_id, asset_id)
    storage.relink(asset, await upload_bytes(file))
    return {"asset_id": asset.id}


def signature(value):
    return hmac.new(TOKEN.encode(), value.encode(), hashlib.sha256).hexdigest()


@app.get("/api/projects/{project_id}/assets/{asset_id}/url", dependencies=auth)
def asset_url(project_id: str, asset_id: str):
    find_asset(project_id, asset_id)
    expiry = int(time.time()) + 3600
    return {"url": signed_media_url(project_id, asset_id, expiry)}


def signed_media_url(project_id, asset_id, expiry):
    value = f"{project_id}:{asset_id}:{expiry}"
    return f"/api/media/{project_id}/{asset_id}?expires={expiry}&signature={signature(value)}"


@app.get("/api/media/{project_id}/{asset_id}")
def serve_media(project_id: str, asset_id: str, expires: int, signature: str):
    expected = globals()["signature"](f"{project_id}:{asset_id}:{expires}")
    if expires < time.time() or not hmac.compare_digest(signature, expected):
        raise HTTPException(401, "Liên kết media đã hết hạn")
    asset = find_asset(project_id, asset_id)
    path = storage.asset_path(asset.path)
    if not path.is_file():
        raise HTTPException(404, "Tệp bị thiếu; nhập lại bản gốc từ thư viện")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=600"})


@app.get("/api/projects/{project_id}/assets/{asset_id}/frame", dependencies=auth)
def extract_frame(project_id: str, asset_id: str, timestamp: float = Query(ge=0, default=0)):
    asset = find_asset(project_id, asset_id)
    return Response(media.frame(storage.asset_path(asset.path), timestamp), media_type="image/png")


@app.get("/api/projects/{project_id}/assets/{asset_id}/timestamps", dependencies=auth)
def frame_timestamps(project_id: str, asset_id: str, start: float = Query(ge=0, default=0)):
    return media.timestamps(storage.asset_path(find_asset(project_id, asset_id).path), start)


@app.get("/api/projects/{project_id}/assets/{asset_id}/contact-sheet", dependencies=auth)
def contact_sheet(project_id: str, asset_id: str):
    return Response(
        media.contact_sheet(storage.asset_path(find_asset(project_id, asset_id).path)), media_type="image/png"
    )


@app.get("/api/projects/{project_id}/assets/{asset_id}/analysis", dependencies=auth)
def analyze_asset(project_id: str, asset_id: str, samples: int = Query(default=24, ge=2, le=120)):
    return media.analyze(storage.asset_path(find_asset(project_id, asset_id).path), samples)


@app.post("/api/projects/{project_id}/rough-cut", dependencies=auth)
def rough_cut(project_id: str):
    state = read_project(project_id)
    p = Project.model_validate(state["project"])
    p.timeline = []
    cursor = 0
    for shot in p.shots:
        if shot.needs_review or shot.status == "rejected":
            continue
        asset = next(
            (
                a
                for a in reversed(p.assets)
                if a.shot_id == shot.id and a.approved and a.media_type in {"video", "image"}
            ),
            None,
        )
        if asset:
            duration = min(shot.duration, asset.metadata.get("duration") or shot.duration)
            p.timeline.append(Clip(asset_id=asset.id, shot_id=shot.id, start=cursor, duration=duration))
            cursor += duration
    if not p.timeline:
        raise ValueError("Chưa có media đã duyệt cho phân cảnh đủ điều kiện dựng.")
    return save_project(p, state["revision"])


@app.get("/api/projects/{project_id}/export/{kind}", dependencies=auth)
def export_project(project_id: str, kind: str):
    p = Project.model_validate(read_project(project_id)["project"])
    types = {
        "json": (lambda: p.model_dump_json(indent=2).encode(), "application/json", "project.json"),
        "zip": (lambda: exports.portable(p), "application/zip", "project.zip"),
        "csv": (lambda: exports.shot_csv(p), "text/csv; charset=utf-8", "shots.csv"),
        "xlsx": (
            lambda: exports.workbook(p),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "storyboard.xlsx",
        ),
        "srt": (
            lambda: imports.subtitles_text(p.subtitles).encode(),
            "text/plain; charset=utf-8",
            "subtitles.srt",
        ),
        "vtt": (
            lambda: imports.subtitles_text(p.subtitles, True).encode(),
            "text/vtt; charset=utf-8",
            "subtitles.vtt",
        ),
        "markdown": (
            lambda: "\n\n".join(
                f"## {s.id} {s.title}\n\n{s.image_prompt}\n\n{s.video_prompt}" for s in p.shots
            ).encode(),
            "text/markdown; charset=utf-8",
            "prompts.md",
        ),
    }
    if kind not in types:
        raise HTTPException(404, "Định dạng chưa hỗ trợ")
    factory, content_type, filename = types[kind]
    return Response(
        factory(),
        media_type=content_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def run_render(task_id, document, relative, upscale):
    try:
        output = managed_path(relative)
        output.parent.mkdir(parents=True, exist_ok=True)
        exports.render(Project.model_validate(document), output, upscale)
        with Session.begin() as db:
            task = db.get(TaskRecord, task_id)
            task.status = "completed"
            task.payload = {**task.payload, "progress": 100, "output": relative}
    except Exception as error:
        with Session.begin() as db:
            task = db.get(TaskRecord, task_id)
            task.status = "failed"
            task.payload = {**task.payload, "error": str(error)}


@app.post("/api/projects/{project_id}/render", dependencies=auth)
def render_project(project_id: str, allow_upscale: bool = False):
    p = read_project(project_id)["project"]
    if not p["timeline"]:
        raise ValueError("Timeline chưa có clip")
    task_id = uid()
    relative = f"projects/{project_id}/exports/{task_id}.mp4"
    with Session.begin() as db:
        db.add(
            TaskRecord(
                id=task_id,
                key=uid(),
                project_id=project_id,
                shot_id="render",
                status="running",
                payload={
                    "provider": "local-ffmpeg",
                    "kind": "render",
                    "title": "Dựng MP4 · V1 + âm thanh",
                    "progress": 0,
                },
            )
        )
    pool.submit(run_render, task_id, p, relative, allow_upscale)
    return {"task_id": task_id}


@app.get("/api/tasks/{task_id}/download", dependencies=auth)
def download_render(task_id: str):
    with Session() as db:
        task = db.get(TaskRecord, task_id)
        if not task or task.status != "completed" or not task.payload.get("output"):
            raise HTTPException(404, "Chưa có bản dựng")
        return FileResponse(managed_path(task.payload["output"]), filename="rough-cut.mp4")


@app.get("/api/events", dependencies=auth)
async def events(request: Request, project_id: str):
    async def stream():
        last = None
        while not await request.is_disconnected():
            current = json.dumps(tasks(project_id), ensure_ascii=False)
            if current != last:
                yield f"data: {current}\n\n"
                last = current
            else:
                yield ": heartbeat\n\n"
            await asyncio.sleep(2)

    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@app.post("/api/extension/pairing-code", dependencies=auth)
def pairing_code():
    code = secrets.token_hex(4).upper()
    put_setting("pairing", {"hash": hashlib.sha256(code.encode()).hexdigest(), "expires": time.time() + 120})
    return {"code": code, "expires_in": 120}


class PairRequest(BaseModel):
    code: str = Field(max_length=100)


@app.post("/api/extension/pair")
def pair_extension(request: Request, payload: PairRequest):
    origin = request.headers.get("origin", "")
    import re

    if not re.fullmatch(r"chrome-extension://[a-p]{32}", origin):
        raise HTTPException(403, "Chỉ tiện ích Chrome được ghép đôi")
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        row = db.get(Setting, "pairing")
        pairing = json.loads(row.value) if row else {}
        if pairing.get("expires", 0) < time.time() or not hmac.compare_digest(
            pairing.get("hash", ""), hashlib.sha256(payload.code.upper().encode()).hexdigest()
        ):
            raise HTTPException(403, "Mã không đúng hoặc hết hạn")
        token = secrets.token_urlsafe(32)
        db.merge(
            Setting(
                key="extension",
                value=json.dumps(
                    {"token_hash": hashlib.sha256(token.encode()).hexdigest(), "origin": origin}
                ),
            )
        )
        db.delete(row)
    return {"token": token}


@app.delete("/api/extension/pair", dependencies=auth)
def revoke_extension():
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        for key in ("extension", "pairing"):
            row = db.get(Setting, key)
            if row:
                db.delete(row)
    return {"revoked": True}


def paired_extension(request: Request, authorization: str = Header(default="")):
    config = get_setting("extension", {})
    received = hashlib.sha256(authorization.removeprefix("Bearer ").encode()).hexdigest()
    if request.headers.get("origin") != config.get("origin") or not hmac.compare_digest(
        received, config.get("token_hash", "")
    ):
        raise HTTPException(401, "Tiện ích chưa được ghép đôi")


@app.get("/api/extension/projects", dependencies=[Depends(paired_extension)])
@app.post("/api/extension/projects", dependencies=[Depends(paired_extension)])
def extension_projects():
    return [
        {
            "id": p["id"],
            "name": p["name"],
            "shots": [
                {
                    "id": s["id"],
                    "title": s["title"],
                    "image_prompt": s["image_prompt"],
                    "video_prompt": s["video_prompt"],
                    "model_id": s["model_id"],
                    "image_model_id": s["image_model_id"],
                }
                for s in read_project(p["id"])["project"]["shots"]
            ],
        }
        for p in list_projects()
        if not p["archived"]
    ]


@app.post(
    "/api/extension/projects/{project_id}/shots/{shot_id}/references",
    dependencies=[Depends(paired_extension)],
)
def extension_references(project_id: str, shot_id: str):
    project = Project.model_validate(read_project(project_id)["project"])
    shot = next((s for s in project.shots if s.id == shot_id), None)
    if project.archived or not shot:
        raise HTTPException(404, "Không tìm thấy phân cảnh.")
    ids = [*compile_prompt(project, shot)["references"], shot.first_frame_id, shot.last_frame_id]
    assets = {a.id: a for a in project.assets if a.media_type == "image"}
    expiry = int(time.time()) + 600
    return {
        "references": [
            {"name": assets[i].name, "url": signed_media_url(project_id, i, expiry)}
            for i in dict.fromkeys(ids)
            if i in assets
        ],
        "resolution": shot.resolution,
        "aspect_ratio": project.aspect_ratio,
        "duration": shot.duration,
        "seed": shot.seed,
    }


# The heartbeat describes an open panel in this local server process.
_panel_activity = {"origin": "", "last_seen": 0.0}


class FireflyTransfer(BaseModel):
    shot_id: str = Field(min_length=1, max_length=100)
    kind: Literal["image", "video"]


@app.get("/api/extension/connection", dependencies=auth)
def extension_connection():
    paired = get_setting("extension", {})
    return {
        "paired": bool(paired),
        "online": bool(
            paired
            and paired.get("token_hash") == _panel_activity["origin"]
            and time.monotonic() - _panel_activity["last_seen"] < 20
        ),
    }


@app.post("/api/projects/{project_id}/firefly-transfer", dependencies=auth)
def transfer_to_firefly(project_id: str, request: FireflyTransfer):
    if read_project(project_id)["project"].get("archived"):
        raise HTTPException(409, "Mở lại dự án đã lưu trữ trước khi gửi.")
    params = QueueRequest(shot_ids=[request.shot_id], kind=request.kind)
    task_id = enqueue(project_id, params)["task_ids"][0]
    # Repeated clicks reuse the open take. A subsequent send after completion starts a new version.
    while True:
        with Session.begin() as db:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            task = db.get(TaskRecord, task_id)
            if task.status not in {"completed", "cancelled", "failed"}:
                if task.status in {"paused", "unknown"}:
                    raise HTTPException(409, "Đối chiếu hoặc tiếp tục tác vụ trong Hàng đợi trước khi gửi.")
                task.payload = {**task.payload, "panel_requested": True, "panel_requested_at": time.time()}
                return {"id": task.id, "status": task.status, **extension_connection()}
        params.previous_task_id = task_id
        task_id = enqueue(project_id, params)["task_ids"][0]


@app.post("/api/extension/unpair", dependencies=[Depends(paired_extension)])
def unpair_panel(authorization: str = Header()):
    digest = hashlib.sha256(authorization.removeprefix("Bearer ").encode()).hexdigest()
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        current = db.get(Setting, "extension")
        if current and hmac.compare_digest(json.loads(current.value)["token_hash"], digest):
            db.delete(current)
    return {"revoked": True}


@app.post("/api/extension/check", dependencies=[Depends(paired_extension)])
def check_panel_connection():
    return {"paired": True}


@app.post("/api/extension/transfers", dependencies=[Depends(paired_extension)])
def panel_transfers(authorization: str = Header()):
    _panel_activity.update(
        origin=hashlib.sha256(authorization.removeprefix("Bearer ").encode()).hexdigest(),
        last_seen=time.monotonic(),
    )
    with Session() as db:
        rows = db.scalars(
            select(TaskRecord)
            .where(
                TaskRecord.status.in_(["waiting_for_approval", "waiting_for_provider", "running"]),
                TaskRecord.payload["panel_requested"].as_boolean().is_(True),
            )
            .order_by(
                TaskRecord.payload["panel_requested_at"].as_float(), TaskRecord.created_at, TaskRecord.id
            )
        )
        return [
            {
                "id": r.id,
                "dispatch": str(r.payload.get("panel_requested_at", r.id)),
                "result_ready": bool(r.payload.get("candidate_asset_id")),
                "project_id": r.project_id,
                "shot_id": r.shot_id,
                "title": r.payload["title"],
                "kind": r.payload["kind"],
                "version": r.payload.get("version", 1),
            }
            for r in rows
        ]


@app.post("/api/extension/transfers/{task_id}", dependencies=[Depends(paired_extension)])
def panel_transfer(task_id: str):
    with Session() as db:
        task = db.get(TaskRecord, task_id)
        if (
            not task
            or not task.payload.get("panel_requested")
            or task.status not in {"waiting_for_approval", "waiting_for_provider", "running"}
        ):
            raise HTTPException(409, "Lượt này không còn chờ chuẩn bị.")
        payload = task.payload
        project = Project.model_validate(read_project(task.project_id)["project"])
        if project.archived:
            raise HTTPException(409, "Dự án đã lưu trữ.")
        settings = payload.get("settings", {})
        refs = dict.fromkeys(
            [*settings.get("references", []), settings.get("first_frame_id"), settings.get("last_frame_id")]
        )
        approved = {a.id: a for a in project.assets if a.approved and a.media_type == "image"}
        expiry = int(time.time()) + 600
        return {
            "id": task.id,
            "title": payload["title"],
            "shot_id": task.shot_id,
            "kind": payload["kind"],
            "prompt": payload["prompt"],
            "model": payload.get("model_name", payload["model_id"]),
            "settings": settings,
            "generation_duration": payload.get("generation_duration"),
            "estimate": payload.get("estimated_credits"),
            "warnings": payload.get("warnings", []),
            "references": [
                {"name": approved[i].name, "url": signed_media_url(task.project_id, i, expiry)}
                for i in refs
                if i in approved
            ],
        }


@app.post("/api/extension/transfers/{task_id}/prepared", dependencies=[Depends(paired_extension)])
def confirm_form_preparation(task_id: str):
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        task = db.get(TaskRecord, task_id)
        if (
            not task
            or not task.payload.get("panel_requested")
            or task.status not in {"waiting_for_approval", "waiting_for_provider", "running"}
        ):
            raise HTTPException(409, "Lượt này không còn chờ chuẩn bị.")
        task.payload = {**task.payload, "browser_prepared_at": time.time()}
    return {"prepared": True}


@app.exception_handler(IntegrityError)
async def conflict(_, __):
    return JSONResponse(status_code=409, content={"detail": "Xung đột dữ liệu. Tải lại trước khi thử lại."})


dist = ROOT / "apps/web/dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="web")

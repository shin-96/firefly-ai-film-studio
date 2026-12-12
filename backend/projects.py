from copy import deepcopy

from fastapi import HTTPException
from sqlalchemy import func, select, update

from backend.database import ProjectRecord, Session, TaskRecord, Version, now
from backend.schemas import Project, uid


def upgrade_model_choices(document):
    """Preserve the legacy shared selection when reading stored or portable projects."""
    shots = document.get("shots") if isinstance(document, dict) else None
    if not isinstance(shots, list) or not any(
        isinstance(s, dict) and "image_model_id" not in s for s in shots
    ):
        return document
    from backend.providers import registry
    from backend.schemas import Shot

    image_models = {m.id for m in registry() if m.kind == "image"}
    document = deepcopy(document)
    for shot in document["shots"]:
        if isinstance(shot, dict) and "image_model_id" not in shot:
            if isinstance(shot.get("model_id"), str) and shot["model_id"] in image_models:
                shot["image_model_id"] = shot["model_id"]
                shot["model_id"] = Shot.model_fields["model_id"].default
            else:
                shot["image_model_id"] = Shot.model_fields["image_model_id"].default
    return document


def read_project(project_id: str):
    with Session() as db:
        row = db.get(ProjectRecord, project_id)
        if not row:
            raise HTTPException(404, "Dự án không tồn tại")
        document = upgrade_model_choices(row.document)
        return {"project": document, "revision": row.revision, "updated_at": row.updated_at.isoformat()}


def validate_media_links(project: Project):
    assets = {a.id for a in project.assets}
    if any(c.asset_id not in assets for c in project.timeline):
        raise ValueError("Timeline chứa clip thiếu tài sản trong thư viện.")
    if any(not assets.issuperset(s.asset_ids) for s in project.shots):
        raise ValueError("Phân cảnh chứa kết quả không có trong thư viện.")


def create_project(project: Project):
    validate_media_links(project)
    with Session.begin() as db:
        if db.get(ProjectRecord, project.id):
            raise HTTPException(409, "ID dự án đã tồn tại")
        db.add(ProjectRecord(id=project.id, name=project.name, document=project.model_dump(mode="json")))
    return read_project(project.id)


def save_project(project: Project, revision: int):
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        row = db.get(ProjectRecord, project.id)
        if not row:
            raise HTTPException(404, "Dự án không tồn tại")
        if row.revision != revision:
            raise HTTPException(409, "Dự án đã thay đổi ở cửa sổ khác. Hãy tải lại trước khi lưu.")
        old = Project.model_validate(row.document)
        removed = {s.id for s in old.shots} - {s.id for s in project.shots}
        if removed and db.scalar(
            select(TaskRecord.id)
            .where(
                TaskRecord.project_id == project.id,
                TaskRecord.shot_id.in_(removed),
                TaskRecord.status.not_in(["completed", "cancelled", "failed"]),
            )
            .limit(1)
        ):
            raise HTTPException(409, "Kết thúc tác vụ đang chờ trước khi bỏ phân cảnh liên quan.")
        changed = {
            c.id
            for c in project.characters
            for previous in old.characters
            if c.id == previous.id
            and (
                c.master_asset_id != previous.master_asset_id
                or c.identity_prompt != previous.identity_prompt
                or c.attributes != previous.attributes
                or c.negative_constraints != previous.negative_constraints
            )
        }
        for shot in project.shots:
            if changed.intersection(shot.character_ids):
                shot.needs_review = True
        by_asset_id = {a.id: a for a in project.assets}
        for asset in old.assets:
            current = by_asset_id.get(asset.id)
            if asset.approved and (
                not current
                or current.path != asset.path
                or current.sha256 != asset.sha256
                or not current.approved
            ):
                raise HTTPException(
                    409, "Không được ghi đè hoặc xóa tài sản đã duyệt. Hãy tạo phiên bản mới."
                )
        validate_media_links(project)
        db.add(Version(id=uid(), project_id=project.id, revision=revision, document=deepcopy(row.document)))
        result = db.execute(
            update(ProjectRecord)
            .where(ProjectRecord.id == project.id, ProjectRecord.revision == revision)
            .values(
                name=project.name,
                document=project.model_dump(mode="json"),
                revision=revision + 1,
                updated_at=now(),
            )
        )
        if result.rowcount != 1:
            raise HTTPException(409, "Concurrent project update")
    return read_project(project.id)


def list_projects():
    with Session() as db:
        summaries = select(
            ProjectRecord.id, ProjectRecord.name, ProjectRecord.revision, ProjectRecord.updated_at,
            func.json_extract(ProjectRecord.document, "$.description").label("description"),
            func.json_extract(ProjectRecord.document, "$.archived").label("archived"),
            func.json_array_length(ProjectRecord.document, "$.shots").label("shots"),
        ).order_by(ProjectRecord.updated_at.desc())
        return [
            {
                "id": p.id,
                "name": p.name,
                "revision": p.revision,
                "updated_at": p.updated_at.isoformat(),
                "description": p.description or "",
                "archived": bool(p.archived),
                "shots": p.shots or 0,
            }
            for p in db.execute(summaries)
        ]


def recover_tasks():
    with Session.begin() as db:
        for task in db.scalars(select(TaskRecord).where(TaskRecord.status == "running")):
            task.status = "unknown"
            task.payload = {
                **task.payload,
                "error": "Ứng dụng đã khởi động lại; kiểm tra kết quả trước khi thử lại.",
            }

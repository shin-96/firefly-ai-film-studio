from copy import deepcopy

from fastapi import HTTPException
from sqlalchemy import select, update

from backend.database import ProjectRecord, Session, TaskRecord, Version, now
from backend.schemas import Project, uid


def read_project(project_id: str):
    with Session() as db:
        row = db.get(ProjectRecord, project_id)
        if not row:
            raise HTTPException(404, "Dự án không tồn tại")
        document = row.document
        if any("image_model_id" not in s for s in document["shots"]):
            from backend.providers import registry
            from backend.schemas import Shot
            image_models = {m.id for m in registry() if m.kind == "image"}
            document = deepcopy(document)
            for shot in document["shots"]:
                if "image_model_id" not in shot:
                    if shot["model_id"] in image_models:
                        shot["image_model_id"] = shot["model_id"]
                        shot["model_id"] = Shot.model_fields["model_id"].default
                    else:
                        shot["image_model_id"] = Shot.model_fields["image_model_id"].default
        return {"project": document, "revision": row.revision, "updated_at": row.updated_at.isoformat()}


def create_project(project: Project):
    with Session.begin() as db:
        if db.get(ProjectRecord, project.id):
            raise HTTPException(409, "ID dự án đã tồn tại")
        db.add(ProjectRecord(id=project.id, name=project.name, document=project.model_dump(mode="json")))
    return read_project(project.id)


def save_project(project: Project, revision: int):
    with Session.begin() as db:
        row = db.get(ProjectRecord, project.id)
        if not row:
            raise HTTPException(404, "Dự án không tồn tại")
        if row.revision != revision:
            raise HTTPException(409, "Dự án đã thay đổi ở cửa sổ khác. Hãy tải lại trước khi lưu.")
        old = Project.model_validate(row.document)
        changed = {
            c.id
            for c in project.characters
            for previous in old.characters
            if c.id == previous.id
            and (
                c.master_asset_id != previous.master_asset_id or c.identity_prompt != previous.identity_prompt
            )
        }
        for shot in project.shots:
            if changed.intersection(shot.character_ids):
                shot.needs_review = True
        for asset in old.assets:
            current = next((a for a in project.assets if a.id == asset.id), None)
            if asset.approved and (
                not current
                or current.path != asset.path
                or current.sha256 != asset.sha256
                or not current.approved
            ):
                raise HTTPException(
                    409, "Không được ghi đè hoặc xóa tài sản đã duyệt. Hãy tạo phiên bản mới."
                )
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
        return [
            {
                "id": p.id,
                "name": p.name,
                "revision": p.revision,
                "updated_at": p.updated_at.isoformat(),
                "description": p.document.get("description", ""),
                "archived": p.document.get("archived", False),
                "shots": len(p.document.get("shots", [])),
            }
            for p in db.scalars(select(ProjectRecord).order_by(ProjectRecord.updated_at.desc()))
        ]


def recover_tasks():
    with Session.begin() as db:
        for task in db.scalars(select(TaskRecord).where(TaskRecord.status == "running")):
            task.status = "unknown"
            task.payload = {
                **task.payload,
                "error": "Ứng dụng đã khởi động lại; kiểm tra kết quả trước khi thử lại.",
            }

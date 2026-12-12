"""Schedule explicitly claimed local handoffs. Provider calls are performed by the creator."""

import json
import time

from fastapi import APIRouter, HTTPException
from pydantic import Field
from sqlalchemy import select

from backend.database import Session, Setting, TaskRecord, get_setting, put_setting
from backend.projects import read_project
from backend.schemas import Record

router = APIRouter(prefix="/api")


class Limits(Record):
    concurrency: int = Field(default=6, ge=1, le=32)
    per_minute: int = Field(default=6, ge=1, le=120)


class Ordering(Record):
    priority: int = Field(ge=0, le=9)
    dependencies: list[str] = Field(default_factory=list, max_length=100)


@router.get("/handoff-limits")
def limits():
    return Limits.model_validate(get_setting("handoff-limits", {}))


@router.put("/handoff-limits")
def update_limits(request: Limits):
    put_setting("handoff-limits", request.model_dump())
    return request


def project_tasks(db, project_id):
    return {t.id: t for t in db.scalars(select(TaskRecord).where(TaskRecord.project_id == project_id))}


@router.put("/tasks/{task_id}/ordering")
def set_ordering(task_id: str, request: Ordering):
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        task = db.get(TaskRecord, task_id)
        if not task:
            raise HTTPException(404, "Không tìm thấy tác vụ.")
        if task.payload.get("provider") != "firefly-manual" or task.status not in {
            "waiting_for_approval",
            "waiting_for_provider",
            "paused",
        }:
            raise HTTPException(409, "Chỉ sửa lịch của tác vụ đang chờ.")
        tasks = project_tasks(db, task.project_id)
        deps = list(dict.fromkeys(request.dependencies))
        if any(i not in tasks or tasks[i].status in {"failed", "cancelled"} for i in deps):
            raise ValueError("Tác vụ phụ thuộc không hợp lệ.")
        seen = set()
        pending = list(deps)
        while pending:
            item = pending.pop()
            if item == task_id:
                raise ValueError("Các tác vụ không thể phụ thuộc vòng tròn.")
            if item not in seen and item in tasks:
                seen.add(item)
                pending.extend(tasks[item].payload.get("dependencies", []))
        task.payload = {**task.payload, "priority": request.priority, "dependencies": deps}
    return {"updated": True}


def requires_predecessor(db, task):
    ids = task.payload.get("dependencies", [])
    if not ids:
        return False
    completed = db.scalars(
        select(TaskRecord.id).where(TaskRecord.id.in_(ids), TaskRecord.status == "completed")
    ).all()
    return len(completed) != len(ids)


@router.post("/projects/{project_id}/claim-handoff")
def claim(project_id: str):
    read_project(project_id)
    with Session.begin() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        config = limits()
        tasks = list(db.scalars(select(TaskRecord)))
        manual = [t for t in tasks if t.payload.get("provider") == "firefly-manual"]
        if sum(t.status in {"running", "unknown"} for t in manual) >= config.concurrency:
            raise HTTPException(409, "Các lượt đang làm hoặc chờ đối chiếu đã đạt giới hạn đồng thời.")
        clock = time.time()
        recent = [t for t in get_setting("handoff-times", []) if t > clock - 60]
        if len(recent) >= config.per_minute:
            raise HTTPException(429, "Đã đạt giới hạn nhận lượt trong một phút. Vui lòng đợi.")
        completed = {t.id for t in tasks if t.status == "completed"}
        eligible = [
            t
            for t in manual
            if t.project_id == project_id
            and t.status == "waiting_for_provider"
            and completed.issuperset(t.payload.get("dependencies", []))
        ]
        if not eligible:
            raise HTTPException(
                409, "Chưa có lượt sẵn sàng. Xác nhận cấu hình và hoàn tất tác vụ phụ thuộc trước."
            )
        task = min(eligible, key=lambda t: (-t.payload.get("priority", 0), t.created_at, t.id))
        task.status = "running"
        task.payload = {**task.payload, "claimed_at": clock}
        db.merge(Setting(key="handoff-times", value=json.dumps([*recent, clock])))
        return {"id": task.id, "title": task.payload["title"]}

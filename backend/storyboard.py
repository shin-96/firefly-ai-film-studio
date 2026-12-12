"""Revision-checked editorial operations, shared by all storyboard views."""
from difflib import SequenceMatcher
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import Field
from sqlalchemy import select

from backend.database import Session, TaskRecord, Version
from backend.projects import read_project, save_project
from backend.prompt_engine import compile_prompt
from backend.providers import registry
from backend.schemas import Project, Record, Shot

router = APIRouter(prefix="/api/projects/{project_id}")


class BatchRequest(Record):
    revision: int = Field(ge=1)
    shot_ids: list[str] = Field(min_length=1, max_length=5000)
    operation: Literal["camera", "image_model_id", "model_id", "reference", "compile", "merge", "duration"]
    value: str = ""


def merge(project: Project, shots: list[Shot]):
    first, last = shots[0], shots[-1]
    start = project.shots.index(first)
    if len(shots) < 2 or project.shots[start:start+len(shots)] != shots or any(s.scene_id != first.scene_id for s in shots):
        raise ValueError("Chọn ít nhất hai phân cảnh liền nhau trong cùng một cảnh.")
    removed = {s.id for s in shots[1:]}
    with Session() as db:
        if db.scalar(select(TaskRecord.id).where(TaskRecord.project_id == project.id, TaskRecord.shot_id.in_(removed), TaskRecord.status.not_in(["completed", "cancelled", "failed"])).limit(1)):
            raise ValueError("Hãy kết thúc tác vụ đang chờ của các phân cảnh trước khi gộp.")
    first.duration = sum(s.duration for s in shots)
    first.ending_pose, first.last_frame_id = last.ending_pose, last.last_frame_id
    if len({s.speaker for s in shots if s.dialogue}) > 1:
        first.dialogue = "\n".join(f"{s.speaker}: {s.dialogue}" if s.speaker else s.dialogue for s in shots if s.dialogue)
        first.speaker = ""
    else:
        first.speaker = next((s.speaker for s in shots if s.dialogue), first.speaker)
        first.dialogue = "\n".join(s.dialogue for s in shots if s.dialogue)
    for field in ("description", "action", "notes", "image_prompt", "video_prompt"):
        setattr(first, field, "\n".join(dict.fromkeys(getattr(s, field) for s in shots if getattr(s, field))))
    for field in ("character_ids", "prop_ids", "reference_ids", "asset_ids"):
        setattr(first, field, list(dict.fromkeys(i for s in shots for i in getattr(s, field))))
    first.needs_review, first.status = True, "draft"
    project.shots = [s for s in project.shots if s.id not in removed]
    for i, shot in enumerate(project.shots):
        shot.order = i
    for linked in [*project.assets, *project.timeline]:
        if linked.shot_id in removed:
            linked.shot_id = first.id


@router.post("/shots/batch")
def edit_batch(project_id: str, request: BatchRequest):
    state = read_project(project_id)
    if state["revision"] != request.revision:
        raise HTTPException(409, "Dự án đã thay đổi. Tải lại trước khi sửa nhóm.")
    p = Project.model_validate(state["project"])
    ids = set(request.shot_ids)
    shots = [s for s in p.shots if s.id in ids]
    if len(shots) != len(ids):
        raise ValueError("Nhóm chứa phân cảnh không tồn tại.")
    op = request.operation
    if op == "merge":
        merge(p, shots)
    elif op == "compile":
        for s in shots:
            compiled = compile_prompt(p, s)
            s.image_prompt, s.video_prompt = compiled["image"], compiled["video"]
            if s.status == "draft":
                s.status = "prompt_ready"
    elif op == "reference":
        if not any(a.id == request.value and a.media_type == "image" for a in p.assets):
            raise ValueError("Chọn ảnh tham chiếu trong thư viện dự án.")
        for s in shots:
            if request.value not in s.reference_ids:
                s.reference_ids.append(request.value)
                s.needs_review = True
    else:
        from backend.prompt_engine import SHOT_TYPES
        if op == "camera" and request.value not in SHOT_TYPES:
            raise ValueError("Cỡ cảnh không hợp lệ.")
        if op in {"model_id", "image_model_id"} and not any(
            m.id == request.value and m.kind == ("image" if op == "image_model_id" else "video") for m in registry()
        ):
            raise ValueError("Mô hình không đúng loại.")
        for s in shots:
            setattr(s, op, request.value)
            s.needs_review = True
    return save_project(p, request.revision)


@router.get("/shots/{shot_id}/prompt-history")
def prompt_history(project_id: str, shot_id: str):
    state = read_project(project_id)
    current = next((s for s in state["project"]["shots"] if s["id"] == shot_id), None)
    if not current:
        raise HTTPException(404, "Không tìm thấy phân cảnh.")
    history = []
    last = (current["image_prompt"], current["video_prompt"])
    with Session() as db:
        rows = db.scalars(select(Version).where(Version.project_id == project_id).order_by(Version.revision.desc()).limit(100))
        for row in rows:
            previous = next((s for s in row.document["shots"] if s["id"] == shot_id), None)
            if not previous:
                continue
            pair = (previous["image_prompt"], previous["video_prompt"])
            if pair == last:
                continue
            entry = {"revision": row.revision}
            for field in ("image_prompt", "video_prompt"):
                before, after = previous[field].splitlines(), current[field].splitlines()
                matcher = SequenceMatcher(None, before, after, autojunk=False)
                entry[field] = [
                    {"removed": before[a:b], "added": after[c:d]}
                    for tag,a,b,c,d in matcher.get_opcodes() if tag != "equal"
                ]
            history.append(entry)
            last = pair
            if len(history) == 20:
                break
    return history

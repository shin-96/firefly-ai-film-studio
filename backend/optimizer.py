from collections import defaultdict
from typing import Literal

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from backend.database import Session, TaskRecord
from backend.projects import read_project
from backend.prompt_engine import reference_ids_for
from backend.providers import generation_estimate, registry
from backend.schemas import Project

router = APIRouter(prefix="/api/projects/{project_id}")


@router.get("/shots/{shot_id}/recommendations")
def recommend(
    project_id: str,
    shot_id: str,
    kind: Literal["image", "video"],
    mode: Literal["economy", "balanced", "quality"],
):
    state = read_project(project_id)
    p = Project.model_validate(state["project"])
    shot = next((s for s in p.shots if s.id == shot_id), None)
    if not shot:
        raise HTTPException(404, "Không tìm thấy phân cảnh.")
    with Session() as db:
        pending = [
            t.payload.get("estimated_credits")
            for t in db.scalars(
                select(TaskRecord).where(
                    TaskRecord.project_id == p.id,
                    TaskRecord.status.not_in(["completed", "cancelled", "failed"]),
                )
            )
            if t.payload.get("kind") in {"image", "video"}
        ]
    available = max(
        0,
        p.budget * (1 - p.reserve_percent / 100)
        - p.actual_credits
        - sum(c for c in pending if c is not None),
    )
    candidates = []
    refs = reference_ids_for(p, shot)
    for model in registry():
        if (
            model.kind != kind
            or not model.available
            or shot.resolution not in model.resolutions
            or p.aspect_ratio not in model.aspect_ratios
        ):
            continue
        if len(refs) > model.max_references or (shot.seed is not None and not model.seed):
            continue
        if kind == "video" and (
            (shot.first_frame_id and not model.first_frame)
            or (shot.last_frame_id and not model.last_frame)
            or not any(d >= shot.duration for d in model.durations)
        ):
            continue
        credits = generation_estimate(model, shot.duration)["credits"]
        if credits is None or credits > available:
            continue
        candidates.append(
            {
                "id": model.id,
                "name": model.name,
                "credits": credits,
                "quality": model.quality_rank,
                "unlimited": model.price_unit == "unlimited",
            }
        )
    complex_shot = bool(
        shot.dialogue.strip()
        or len(shot.character_ids) > 1
        or shot.movement in {"Orbit", "Whip Pan", "First Person Running"}
    )
    quality_first = mode == "quality" or (mode == "balanced" and complex_shot)
    candidates.sort(
        key=lambda m: (
            (-m["quality"], m["credits"], m["id"])
            if quality_first
            else (not m["unlimited"], m["credits"], -m["quality"], m["id"])
        )
    )
    return {
        "items": candidates,
        "available": round(available, 3),
        "unknown_pending": pending.count(None),
        "revision": state["revision"],
    }


@router.get("/credit-report")
def credit_report(project_id: str):
    state = read_project(project_id)
    groups = {k: defaultdict(float) for k in ("model", "scene", "month", "version")}
    rows = []
    for_history = {s["id"]: s["scene_id"] for s in state["project"]["shots"]}
    with Session() as db:
        for task in db.scalars(
            select(TaskRecord)
            .where(TaskRecord.project_id == project_id, TaskRecord.status == "completed")
            .order_by(TaskRecord.created_at.desc())
        ):
            data = task.payload
            if "actual_credits" not in data:
                continue
            cost = data["actual_credits"]
            month = (data.get("completed_at") or "")[:7] or "—"
            scene = data.get("scene_id") or for_history.get(task.shot_id, "—")
            for key, label in [
                ("model", data.get("model_id", "—")),
                ("scene", scene),
                ("month", month),
                ("version", f"v{data.get('version', 1)}"),
            ]:
                if cost is not None:
                    groups[key][label] += cost
            rows.append(
                {
                    "id": task.id,
                    "title": data.get("title", task.shot_id),
                    "model": data.get("model_id"),
                    "scene": scene,
                    "month": month,
                    "version": data.get("version", 1),
                    "estimated": data.get("estimated_credits"),
                    "actual": cost,
                }
            )
    total = state["project"]["actual_credits"]
    return {
        "groups": groups,
        "rows": rows,
        "repeat_credits": sum(r["actual"] for r in rows if r["version"] > 1 and r["actual"] is not None),
        "total": total,
        "unattributed": round(total - sum(r["actual"] for r in rows if r["actual"] is not None), 3),
    }

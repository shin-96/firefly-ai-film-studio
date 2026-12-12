from datetime import date

from backend.database import get_setting
from backend.prompt_engine import reference_ids_for
from backend.schemas import Model, Project, Shot

MODEL_NAMES = {
    "image": [
        "Gemini 3.0 Nano Banana Pro",
        "Gemini Nano Banana 2",
        "Gemini Nano Banana 2.1",
        "Gemini Nano Banana 3",
        "GPT Image 2",
        "GPT Image 2.5",
        "Adobe Firefly Image",
    ],
    "video": [
        "Kling 2.5 Turbo",
        "Kling 3.0",
        "Kling 3.0 Omni",
        "Kling 4.0",
        "Seedance 2.0",
        "Seedance 2.0 Fast",
        "Seedance 2.5",
        "Veo 3.1",
        "Veo 3.1 Fast",
        "Veo 3.1 Lite",
        "Runway Gen-4.5",
    ],
}


def defaults():
    return [
        Model(id=name.lower().replace(" ", "-"), name=name, kind=kind).model_dump()
        for kind, names in MODEL_NAMES.items()
        for name in names
    ]


def registry():
    return [Model.model_validate(m) for m in get_setting("models", defaults())]


def estimate(model: Model, duration: float):
    if not model.available:
        return {"credits": None, "reason": "Chưa xác nhận quyền sử dụng mô hình."}
    if model.price_unit == "unlimited":
        try:
            expires = date.fromisoformat(model.promotion_expires or "")
        except ValueError:
            expires = None
        if model.unlimited_confirmed and expires and expires >= date.today():
            return {"credits": 0, "reason": "Ưu đãi không giới hạn đã xác nhận, còn hiệu lực."}
        return {"credits": None, "reason": "Cần xác nhận ưu đãi và ngày hết hạn."}
    if model.price is None or model.price_unit == "unknown":
        return {"credits": None, "reason": "Chưa biết giá; không được tính là miễn phí."}
    return {
        "credits": round(model.price * (duration if model.price_unit == "per_second" else 1), 3),
        "reason": "Ước tính từ cấu hình người dùng.",
    }


def generation_estimate(model: Model, duration: float):
    if model.kind == "video":
        supported = [d for d in model.durations if d >= duration]
        if not supported:
            return {"credits": None, "reason": "Chưa có thời lượng tạo phù hợp."}
        duration = min(supported)
    return estimate(model, duration)


def project_cost(project: Project):
    models = {m.id: m for m in registry()}
    items = []
    known = 0.0
    for shot in project.shots:
        stages = {}
        for kind, model_id in (("image", shot.image_model_id), ("video", shot.model_id)):
            model = models.get(model_id)
            credits = (
                generation_estimate(model, shot.duration)["credits"] if model and model.kind == kind else None
            )
            stages[kind] = {"model_id": model_id, "credits": credits}
            if credits is not None:
                known += credits
        complete = all(stage["credits"] is not None for stage in stages.values())
        items.append(
            {
                "shot_id": shot.id,
                "scene_id": shot.scene_id,
                "model_id": shot.model_id,
                **stages,
                "credits": round(sum(v["credits"] for v in stages.values()), 3) if complete else None,
            }
        )
    return {
        "items": items,
        "known_estimate": round(known, 3),
        "unknown_shots": sum(i["credits"] is None for i in items),
        "actual": project.actual_credits,
        "remaining": project.budget - project.actual_credits,
        "spendable": max(0, project.budget * (1 - project.reserve_percent / 100) - project.actual_credits),
        "budget": project.budget,
        "reserve_percent": project.reserve_percent,
    }


class ManualProvider:
    id = "firefly-manual"
    capabilities = {
        "listModels": True,
        "getModelCapabilities": True,
        "estimateCost": True,
        "validateGenerationRequest": True,
        "prepareImageGeneration": True,
        "prepareVideoGeneration": True,
        "sendToPairedExtension": True,
        "submitGeneration": False,
        "getGenerationStatus": False,
        "cancelGeneration": False,
        "downloadResult": False,
        "getCreditBalance": False,
    }

    def validate(self, project: Project, shot: Shot, kind="video", models=None):
        model_id = shot.image_model_id if kind == "image" else shot.model_id
        model = next(
            (m for m in (registry() if models is None else models) if m.id == model_id and m.kind == kind),
            None,
        )
        if not model:
            return ["Mô hình không tồn tại."]
        errors = []
        if not model.available:
            errors.append("Hãy xác nhận mô hình có trong tài khoản Firefly tại Cài đặt.")
        if shot.resolution not in model.resolutions:
            errors.append("Độ phân giải chưa được xác nhận cho mô hình này.")
        if project.aspect_ratio not in model.aspect_ratios:
            errors.append("Tỉ lệ khung hình chưa được xác nhận.")
        if len(reference_ids_for(project, shot)) > model.max_references:
            errors.append("Số ảnh tham chiếu vượt cấu hình của mô hình.")
        if shot.seed is not None and not model.seed:
            errors.append("Mô hình chưa xác nhận hỗ trợ seed.")
        if kind == "video" and (
            (shot.first_frame_id and not model.first_frame) or (shot.last_frame_id and not model.last_frame)
        ):
            errors.append("Mô hình chưa xác nhận hỗ trợ khung đầu/cuối đã chọn.")
        return errors

    def unsupported(self, operation):
        return {
            "supported": False,
            "operation": operation,
            "reason": "Chế độ thủ công: mở Firefly và thực hiện bằng tài khoản của bạn. Không có API tiêu dùng được xác minh.",
        }

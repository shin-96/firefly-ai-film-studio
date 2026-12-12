import json

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import Field

from backend.imports import director_import, director_instruction
from backend.schemas import Record, Shot

router = APIRouter(prefix="/api/director/ollama")
OLLAMA = "http://127.0.0.1:11434"


class DraftRequest(Record):
    text: str = Field(min_length=1, max_length=120000)
    model: str = Field(min_length=1, max_length=200)


class StoryboardDraft(Record):
    shots: list[Shot] = Field(min_length=1, max_length=5000)


def request_json(endpoint: str, payload=None):
    try:
        with httpx.Client(
            base_url=OLLAMA,
            trust_env=False,
            follow_redirects=False,
            timeout=httpx.Timeout(180 if endpoint == "chat" else 10, connect=2),
        ) as client:
            with client.stream(
                "GET" if payload is None else "POST", f"/api/{endpoint}", json=payload
            ) as response:
                response.raise_for_status()
                content = bytearray()
                for chunk in response.iter_bytes():
                    content.extend(chunk)
                    if len(content) > 8 * 1024 * 1024:
                        raise ValueError("Phản hồi Ollama quá lớn. Hãy chia kịch bản thành đoạn ngắn hơn.")
        data = json.loads(content)
        if not isinstance(data, dict):
            raise ValueError("Ollama trả về dữ liệu không hợp lệ.")
        return data
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            502, f"Ollama báo lỗi HTTP {exc.response.status_code}. Kiểm tra mô hình đang chạy."
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            503, "Không kết nối được Ollama. Mở Ollama trên máy hoặc dùng cách nhập JSON."
        ) from exc


@router.get("/models")
def local_models():
    models = request_json("tags").get("models", [])
    return {
        "models": [
            m["name"]
            for m in models
            if isinstance(m, dict)
            and isinstance(m.get("name"), str)
            and "cloud" not in m["name"].lower()
            and (m.get("details") or {}).get("format") in {"gguf", "safetensors"}
            and not m.get("remote_host")
        ]
    }


@router.post("/draft")
def draft(request: DraftRequest):
    if request.model not in local_models()["models"]:
        raise ValueError("Chọn mô hình đã cài cục bộ.")
    info = request_json("show", {"model": request.model})
    if info.get("remote_model") or info.get("remote_host") or not info.get("model_info"):
        raise ValueError("Không xác nhận được trọng số mô hình cục bộ.")
    data = request_json(
        "chat",
        {
            "model": request.model,
            "stream": False,
            "format": StoryboardDraft.model_json_schema(),
            "messages": [{"role": "user", "content": director_instruction(request.text)}],
            "options": {"temperature": 0.2},
        },
    )
    content = (data.get("message") or {}).get("content")
    if data.get("done") is not True or not isinstance(content, str) or data.get("done_reason") == "length":
        raise ValueError("Ollama chưa trả về bản đầy đủ. Hãy thử đoạn kịch bản ngắn hơn.")
    shots = director_import(content)
    for shot in shots:
        shot.update(status="draft", asset_ids=[], reference_ids=[], first_frame_id=None, last_frame_id=None)
    return {"shots": shots}

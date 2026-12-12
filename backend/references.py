import io
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from PIL import Image, ImageDraw, ImageFont, ImageOps

from backend.projects import read_project
from backend.schemas import Project
from backend.storage import asset_path

router = APIRouter(prefix="/api/projects/{project_id}")


@router.get("/bibles/{kind}/{record_id}/sheet")
def reference_sheet(
    project_id: str,
    kind: Literal["characters", "environments", "props"],
    record_id: str,
    page: int = Query(1, ge=1),
):
    p = Project.model_validate(read_project(project_id)["project"])
    record = next((r for r in getattr(p, kind) if r.id == record_id), None)
    if not record:
        raise HTTPException(404, "Không tìm thấy bản ghi.")
    images = {a.id: a for a in p.assets if a.media_type == "image"}
    ids = list(dict.fromkeys(i for i in [record.master_asset_id, *record.reference_ids] if i in images))
    ids = ids[(page - 1) * 24 : page * 24]
    if not ids:
        raise ValueError("Trang này chưa có ảnh tham chiếu.")
    cols = min(4, len(ids))
    sheet = Image.new("RGB", (cols * 280, 52 + ((len(ids) + cols - 1) // cols) * 210), "#17191e")
    draw = ImageDraw.Draw(sheet)
    for font_name in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            font = ImageFont.truetype(font_name, 15)
            break
        except OSError:
            continue
    else:
        font = ImageFont.load_default(size=15)
    draw.text((12, 14), f"{record.name} · {page}", fill="white", font=font)
    for i, asset_id in enumerate(ids):
        a = images[asset_id]
        x, y = i % cols * 280, 52 + i // cols * 210
        path = asset_path(a.path)
        if not path.is_file():
            raise ValueError(f"Thiếu tệp: {a.name}. Liên kết lại trong thư viện.")
        with Image.open(path) as original:
            original.thumbnail((264, 150))
            thumbnail = ImageOps.exif_transpose(original).convert("RGB")
            thumbnail.thumbnail((264, 150))
            sheet.paste(thumbnail, (x + (280 - thumbnail.width) // 2, y))
        draw.text((x + 8, y + 154), a.name[:28], fill="white", font=font)
        labels = list(record.reference_labels.get(asset_id, []))
        if asset_id == record.master_asset_id:
            labels.insert(0, "Master")
        draw.text((x + 8, y + 178), " · ".join(labels)[:34], fill="#c9bcde", font=font)
    result = io.BytesIO()
    sheet.save(result, format="PNG")
    return Response(result.getvalue(), media_type="image/png")

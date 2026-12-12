import hashlib
import io
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from backend.storage import asset_path, asset_location
from backend.schemas import Asset, Project, uid
from backend.projects import save_project

EXTENSIONS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".mp4",
    ".mov",
    ".mkv",
    ".webm",
    ".wav",
    ".mp3",
    ".m4a",
    ".ogg",
}


def command(args: list[str], timeout=120, binary=False):
    if not shutil.which(args[0]):
        raise ValueError(f"Thiếu {args[0]}. Cài FFmpeg rồi khởi động lại.")
    result = subprocess.run(
        args,
        capture_output=True,
        timeout=timeout,
        shell=False,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if result.returncode:
        raise ValueError(result.stderr.decode("utf-8", errors="replace")[-1500:])
    return result.stdout if binary else result.stdout.decode("utf-8", errors="replace")


def probe(path: Path):
    raw = json.loads(
        command(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)])
    )
    video = next((s for s in raw["streams"] if s["codec_type"] == "video"), {})
    audio = next((s for s in raw["streams"] if s["codec_type"] == "audio"), {})
    return {
        "start_time": float(raw.get("format", {}).get("start_time") or 0),
        "width": video.get("width"),
        "height": video.get("height"),
        "codec": video.get("codec_name"),
        "fps": video.get("avg_frame_rate"),
        "frame_count": video.get("nb_frames"),
        "duration": float(raw.get("format", {}).get("duration", 0)),
        "bitrate": raw.get("format", {}).get("bit_rate"),
        "has_audio": bool(audio),
        "streams": raw["streams"],
    }


def ingest(data: bytes, filename: str, project_id: str, shot_id=None, category="reference"):
    extension = Path(filename).suffix.lower()
    if extension not in EXTENSIONS:
        raise ValueError("Định dạng không hỗ trợ. Dùng PNG, JPEG, WebP, MP4, MOV, MKV, WebM hoặc âm thanh.")
    asset_id = uid()
    relative = asset_location(project_id, f"{asset_id}{extension}")
    path = asset_path(relative)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    try:
        if extension in {".png", ".jpg", ".jpeg", ".webp"}:
            with Image.open(path) as im:
                im.verify()
            with Image.open(path) as im:
                metadata = {"width": im.width, "height": im.height}
            media_type = "image"
        else:
            metadata = probe(path)
            media_type = "video" if metadata.get("width") else "audio"
    except Exception as error:
        path.unlink(missing_ok=True)
        raise ValueError("Tệp media không hợp lệ hoặc không đọc được") from error
    return Asset(
        id=asset_id,
        name=Path(filename).name,
        path=relative,
        media_type=media_type,
        sha256=hashlib.sha256(data).hexdigest(),
        size=len(data),
        shot_id=shot_id,
        category=category,
        metadata=metadata,
    )


def attach(
    state, data: bytes, filename: str, shot_id: str | None, category: str, expected_kind: str | None = None
):
    p = Project.model_validate(state["project"])
    if shot_id and not any(s.id == shot_id for s in p.shots):
        raise ValueError("Unknown shot")
    digest = hashlib.sha256(data).hexdigest()
    duplicate = next((a for a in p.assets if a.sha256 == digest and a.shot_id == shot_id), None)
    if duplicate and expected_kind and duplicate.media_type != expected_kind:
        raise ValueError("Tệp không đúng loại của lượt tạo.")
    if duplicate:
        return {"asset": duplicate, "duplicate": True, **state}
    asset = ingest(data, filename, p.id, shot_id, category)
    if expected_kind and asset.media_type != expected_kind:
        asset_path(asset.path).unlink(missing_ok=True)
        raise ValueError("Tệp không đúng loại của lượt tạo.")
    p.assets.append(asset)
    if shot_id:
        shot = next(s for s in p.shots if s.id == shot_id)
        shot.asset_ids.append(asset.id)
        shot.status = (
            "image_review"
            if asset.media_type == "image"
            else "video_review"
            if asset.media_type == "video"
            else shot.status
        )
    try:
        updated = save_project(p, state["revision"])
    except Exception:
        asset_path(asset.path).unlink(missing_ok=True)
        raise
    return {"asset": asset, "duplicate": False, **updated}


def frame(path: Path, timestamp: float, metadata=None):
    metadata = metadata or probe(path)
    duration = metadata["duration"]
    timestamp = min(timestamp, duration)
    back = 2.0
    while True:
        start = max(0, timestamp - back)
        pts = timestamps(path, start, timestamp - start + 0.5, metadata)
        preceding = [t for t in pts if t <= timestamp + 0.000001]
        if preceding or start == 0:
            timestamp = preceding[-1] if preceding else (pts[0] if pts else timestamp)
            break
        back *= 2
    result = command(
        [
            "ffmpeg",
            "-v",
            "error",
            "-ss",
            str(timestamp),
            "-i",
            str(path),
            "-frames:v",
            "1",
            "-fps_mode",
            "passthrough",
            "-f",
            "image2pipe",
            "-vcodec",
            "png",
            "-",
        ],
        binary=True,
    )
    if not result:
        raise ValueError("Không có khung hình tại thời gian này")
    return result


def timestamps(path: Path, start: float, interval: float = 10, metadata=None):
    # ffprobe seeks on the container clock. Media controls use seconds since its start.
    origin = (metadata or probe(path)).get("start_time", 0)
    absolute = origin + start
    raw = json.loads(
        command(
            [
                "ffprobe",
                "-v",
                "error",
                "-read_intervals",
                f"{absolute:.6f}%{absolute + interval:.6f}",
                "-select_streams",
                "v:0",
                "-show_frames",
                "-show_entries",
                "frame=best_effort_timestamp_time",
                "-of",
                "json",
                str(path),
            ]
        )
    )
    return sorted(
        set(
            round(float(f["best_effort_timestamp_time"]) - origin, 6)
            for f in raw.get("frames", [])
            if "best_effort_timestamp_time" in f
            and absolute - 0.000001 <= float(f["best_effort_timestamp_time"]) <= absolute + interval
        )
    )


def analyze(path: Path, count=24):
    metadata = probe(path)
    if not metadata.get("width"):
        raise ValueError("Cần chọn tệp video")
    count = max(2, min(count, 120))
    duration = metadata["duration"]
    samples, previous = [], None
    for timestamp in np.linspace(0, max(0, duration - 0.05), count):
        data = frame(path, float(timestamp), metadata)
        with Image.open(io.BytesIO(data)) as image:
            image.thumbnail((320, 180))
            gray = np.asarray(image.convert("L"), dtype=np.float32)
            brightness = float(gray.mean())
            difference = (
                float(np.abs(gray - previous).mean())
                if previous is not None and previous.shape == gray.shape
                else 0
            )
            edges = np.asarray(image.convert("L").filter(ImageFilter.FIND_EDGES), dtype=np.float32)
            sharpness = float(edges.var())
            flags = []
            if brightness < 8:
                flags.append("possible_black_frame")
            if sharpness < 20:
                flags.append("possible_blur")
            if previous is not None and difference < 0.2:
                flags.append("possible_freeze")
            if previous is not None and abs(brightness - float(previous.mean())) > 45:
                flags.append("possible_flicker_or_cut")
            samples.append(
                {
                    "timestamp": round(float(timestamp), 3),
                    "brightness": round(brightness, 2),
                    "motion_difference": round(difference, 2),
                    "sharpness": round(sharpness, 2),
                    "flags": flags,
                    "possible_cut": difference > 35,
                }
            )
            previous = gray
    return {
        "metadata": metadata,
        "samples": samples,
        "confidence": "heuristic",
        "method": "Bounded temporal sampling; luminance, edge variance and absolute pixel difference. Not optical flow or verified shot detection.",
        "warning": "Phân tích lấy mẫu, có thể bỏ sót lỗi giữa các mẫu. Cảnh tĩnh không nhất thiết bị đứng hình.",
    }


def contact_sheet(path: Path, count=12):
    metadata = probe(path)
    duration = metadata["duration"]
    sheet = Image.new("RGB", (960, ((count + 3) // 4) * 160), "#14171c")
    from PIL import ImageDraw

    draw = ImageDraw.Draw(sheet)
    for i, timestamp in enumerate(np.linspace(0, max(0, duration - 0.05), count)):
        with Image.open(io.BytesIO(frame(path, float(timestamp), metadata))) as image:
            image.thumbnail((240, 135))
            x, y = (i % 4) * 240, (i // 4) * 160
            sheet.paste(image, (x, y))
            draw.text((x + 6, y + 138), f"{timestamp:.3f}s", fill="white")
    output = io.BytesIO()
    sheet.save(output, format="PNG")
    return output.getvalue()

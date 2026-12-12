import csv
import hashlib
import io
import json
import tempfile
import zipfile
from pathlib import Path

from openpyxl import Workbook

from backend.storage import asset_path
from backend.imports import subtitles_text
from backend.media import command
from backend.schemas import Project


def workbook(project: Project):
    wb = Workbook()
    ws = wb.active
    ws.title = "Storyboard"
    ws.append(
        [
            "Shot",
            "Vào",
            "Ra",
            "Giây",
            "Nội dung",
            "Ảnh gốc",
            "Nano Banana Pro",
            "Máy quay",
            "Seedance 2.0",
            "Vai",
            "Lời Việt",
            "CapCut PC",
        ]
    )
    time = 0
    for s in project.shots:
        ws.append(
            [
                s.title,
                time,
                time + s.duration,
                s.duration,
                s.description,
                "",
                s.image_prompt,
                s.camera,
                s.video_prompt,
                s.speaker,
                s.dialogue,
                s.notes,
            ]
        )
        time += s.duration
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    for row in ws:
        for cell in row:
            if isinstance(cell.value, str):
                cell.data_type = "s"  # Imported creative text must never become an Excel formula.
    result = io.BytesIO()
    wb.save(result)
    return result.getvalue()


def shot_csv(project: Project):
    result = io.StringIO()
    writer = csv.writer(result)
    writer.writerow(
        [
            "id",
            "scene",
            "title",
            "start",
            "end",
            "duration",
            "description",
            "camera",
            "model",
            "image_model",
            "image_prompt",
            "video_prompt",
            "dialogue",
        ]
    )
    time = 0
    for s in project.shots:
        writer.writerow(
            [
                s.id,
                s.scene_id,
                s.title,
                time,
                time + s.duration,
                s.duration,
                s.description,
                s.camera,
                s.model_id,
                s.image_model_id,
                s.image_prompt,
                s.video_prompt,
                s.dialogue,
            ]
        )
        time += s.duration
    return result.getvalue().encode("utf-8-sig")


def portable(project: Project):
    result = io.BytesIO()
    document = project.model_dump(mode="json")
    manifest = []
    with zipfile.ZipFile(result, "w", zipfile.ZIP_DEFLATED) as archive:
        for i, asset in enumerate(project.assets):
            path = asset_path(asset.path)
            if not path.is_file():
                raise ValueError(f"Missing asset: {asset.name}")
            name = f"media/{i + 1:04}_{asset.id}{path.suffix}"
            digest = hashlib.sha256()
            size = 0
            with path.open("rb") as source, archive.open(name, "w") as target:
                while chunk := source.read(1024 * 1024):
                    digest.update(chunk)
                    size += len(chunk)
                    target.write(chunk)
            if size != asset.size or digest.hexdigest() != asset.sha256:
                raise ValueError(f"Tệp đã thay đổi. Kiểm tra lại trước khi sao lưu: {asset.name}")
            document["assets"][i]["path"] = name
            manifest.append({"asset_id": asset.id, "shot_id": asset.shot_id, "file": name})
        archive.writestr("project.json", json.dumps(document, ensure_ascii=False, indent=2))
        archive.writestr(
            "timeline.json",
            json.dumps(
                {"fps": project.fps, "clips": [c.model_dump() for c in project.timeline], "media": manifest},
                ensure_ascii=False,
                indent=2,
            ),
        )
        archive.writestr("subtitles.srt", subtitles_text(project.subtitles))
        archive.writestr("shots.csv", shot_csv(project))
        archive.writestr("storyboard.xlsx", workbook(project))
        archive.writestr(
            "IMPORT-INSTRUCTIONS.txt",
            "GÓI DỰNG PHIM DI ĐỘNG\nGiải nén vào thư mục mới. Nhập media vào trình dựng phim theo shots.csv và timeline.json; nhập subtitles.srt.\nĐây không phải dự án CapCut gốc. Chưa xác minh khả năng mở timeline trong CapCut.\nKhôi phục đầy đủ trong Firefly Studio bằng Nhập dự án ZIP. Tệp gốc được giữ nguyên.\n",
        )
    return result.getvalue()


def tempo(speed: float) -> str:
    filters = []
    while speed < 0.5:
        filters.append("atempo=0.5")
        speed /= 0.5
    while speed > 2:
        filters.append("atempo=2")
        speed /= 2
    filters.append(f"atempo={speed}")
    return ",".join(filters)


def render(project: Project, output: Path, allow_upscale=False):
    clips = sorted([c for c in project.timeline if c.track == 0], key=lambda c: c.start)
    if not clips:
        raise ValueError("Timeline chưa có clip trên track V1")
    assets = {a.id: a for a in project.assets}
    audio_clips = [c for c in project.timeline if c.track != 0]
    if any(assets[c.asset_id].media_type != "audio" for c in audio_clips):
        raise ValueError("Các track bổ sung hiện chỉ hỗ trợ âm thanh. Xuất ZIP để giữ lớp video.")
    visual_end = max(c.start + c.duration for c in clips)
    if any(c.start + c.duration > visual_end + 1 / project.fps for c in audio_clips):
        raise ValueError("Âm thanh vượt quá điểm kết thúc của track V1.")
    cursor = 0
    width, height = {"720p": (1280, 720), "1080p": (1920, 1080), "1440p": (2560, 1440), "4K": (3840, 2160)}[
        project.resolution
    ]
    if project.aspect_ratio == "9:16":
        width, height = height, width
    elif project.aspect_ratio == "1:1":
        width = height
    with tempfile.TemporaryDirectory(prefix="firefly-render-") as tmp:
        segments = []
        for i, clip in enumerate(clips):
            if abs(clip.start - cursor) > 0.04:
                raise ValueError(
                    "Timeline có khoảng trống hoặc clip chồng nhau. Dùng dựng nối tiếp hoặc xuất ZIP."
                )
            asset = assets[clip.asset_id]
            if asset.media_type not in {"video", "image"}:
                raise ValueError("V1 chỉ hỗ trợ ảnh hoặc video")
            if not allow_upscale and (
                asset.metadata.get("width", 0) < width and asset.metadata.get("height", 0) < height
            ):
                raise ValueError(
                    "Độ phân giải nguồn thấp hơn đầu ra. Chọn đầu ra nhỏ hơn hoặc cho phép phóng to."
                )
            path = asset_path(asset.path)
            segment = Path(tmp) / f"{i:05}.mp4"
            inputs = (
                ["-loop", "1", "-i", str(path)]
                if asset.media_type == "image"
                else ["-ss", str(clip.in_point), "-i", str(path)]
            )
            if (
                asset.media_type == "video"
                and clip.in_point + clip.duration * clip.speed > asset.metadata.get("duration", 0) + 0.05
            ):
                raise ValueError("Clip vượt quá thời lượng nguồn")
            has_audio = asset.media_type == "video" and asset.metadata.get("has_audio")
            if not has_audio:
                inputs += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
            vf = f"setpts=(PTS-STARTPTS)/{clip.speed},scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={project.fps}"
            command(
                [
                    "ffmpeg",
                    "-v",
                    "error",
                    *inputs,
                    "-t",
                    str(clip.duration),
                    "-vf",
                    vf,
                    "-map",
                    "0:v:0",
                    "-map",
                    "0:a:0" if has_audio else "1:a:0",
                    "-af",
                    f"aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,{tempo(clip.speed)},volume={clip.volume},apad,atrim=duration={clip.duration}",
                    "-ar",
                    "48000",
                    "-ac",
                    "2",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "192k",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "fast",
                    "-crf",
                    "20",
                    "-pix_fmt",
                    "yuv420p",
                    "-y",
                    str(segment),
                ],
                timeout=3600,
            )
            segments.append(segment)
            cursor += clip.duration
        listing = Path(tmp) / "concat.txt"
        listing.write_text("\n".join(f"file '{p.name}'" for p in segments), encoding="utf-8")
        base = Path(tmp) / "base.mp4"
        command(
            [
                "ffmpeg",
                "-v",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(listing),
                "-c",
                "copy",
                "-movflags",
                "+faststart",
                "-y",
                str(base if audio_clips else output),
            ],
            timeout=3600,
        )
        if audio_clips:
            args = ["ffmpeg", "-v", "error", "-i", str(base)]
            filters = ["[0:a]asetpts=PTS-STARTPTS[base]"]
            labels = ["[base]"]
            for i, clip in enumerate(audio_clips, 1):
                asset = assets[clip.asset_id]
                if clip.in_point + clip.duration * clip.speed > asset.metadata.get("duration", 0) + 0.05:
                    raise ValueError("Clip âm thanh vượt quá thời lượng nguồn")
                args += ["-i", str(asset_path(asset.path))]
                filters.append(
                    f"[{i}:a]atrim=start={clip.in_point}:end={clip.in_point + clip.duration * clip.speed},asetpts=PTS-STARTPTS,{tempo(clip.speed)},volume={clip.volume},adelay={round(clip.start * 1000)}:all=1[a{i}]"
                )
                labels.append(f"[a{i}]")
            filters.append(
                "".join(labels)
                + f"amix=inputs={len(labels)}:duration=first:normalize=0,alimiter=limit=0.95:level=false[mix]"
            )
            command(
                [
                    *args,
                    "-filter_complex",
                    ";".join(filters),
                    "-map",
                    "0:v:0",
                    "-map",
                    "[mix]",
                    "-c:v",
                    "copy",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "192k",
                    "-t",
                    str(cursor),
                    "-movflags",
                    "+faststart",
                    "-y",
                    str(output),
                ],
                timeout=3600,
            )

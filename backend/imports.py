import csv
import io
import json
import re
import zipfile
from itertools import islice
from xml.etree.ElementTree import ParseError

from openpyxl import load_workbook

from backend.schemas import Shot, Subtitle

ALIASES = {
    "Shot": "title",
    "Nội dung": "description",
    "Giây": "duration",
    "Máy quay": "camera",
    "Nano Banana Pro": "image_prompt",
    "Seedance 2.0": "video_prompt",
    "Vai": "speaker",
    "Lời Việt": "dialogue",
    "CapCut PC": "notes",
    "Ảnh gốc": "notes",
    "Vào": "start",
    "Ra": "end",
    "scene": "scene_id",
    "camera": "camera",
    "model": "model_id",
    "image_model": "image_model_id",
    "image_prompt": "image_prompt",
    "video_prompt": "video_prompt",
    "title": "title",
    "description": "description",
    "duration": "duration",
    "dialogue": "dialogue",
}


def safe_archive(data: bytes):
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as error:
        raise ValueError("Tệp ZIP/XLSX không hợp lệ") from error
    total = 0
    members = archive.infolist()
    if len(members) > 20000:
        raise ValueError("Too many archive members")
    if len({member.filename for member in members}) != len(members):
        raise ValueError("Duplicate archive member names")
    for item in members:
        if item.flag_bits & 1:
            raise ValueError("Encrypted archives are not supported")
        total += item.file_size
        if total > 512 * 1024 * 1024:
            raise ValueError("Archive exceeds expanded size limit")
        if (
            item.filename.startswith(("/", "\\"))
            or ".." in item.filename.replace("\\", "/").split("/")
            or ":" in item.filename
        ):
            raise ValueError("Unsafe archive member")
        if (item.external_attr >> 16) & 0o170000 == 0o120000:
            raise ValueError("Symbolic links are not allowed")
    return archive


def spreadsheet(data: bytes, filename: str, mapping: dict | None = None):
    if filename.lower().endswith(".xlsx"):
        with safe_archive(data) as archive:
            if "[Content_Types].xml" not in archive.namelist():
                raise ValueError("Tệp không có cấu trúc XLSX.")
        try:
            workbook = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            try:
                sheet = workbook.active
                if sheet is None or (sheet.max_column or 0)>512:
                    raise ValueError("Trang tính trống hoặc vượt quá 512 cột.")
                rows = list(islice(sheet.iter_rows(values_only=True),5002))
            finally:
                workbook.close()
        except (KeyError, OSError, ParseError, zipfile.BadZipFile) as error:
            raise ValueError("Không đọc được cấu trúc XLSX.") from error
    else:
        try:
            rows = list(islice(csv.reader(io.StringIO(data.decode("utf-8-sig"))),5002))
        except csv.Error as error:
            raise ValueError("CSV không hợp lệ.") from error
    if len(rows)>5001:
        raise ValueError("Giới hạn 5.000 phân cảnh cho mỗi dự án.")
    if not rows:
        raise ValueError("Empty spreadsheet")
    headers = [str(c or "").strip() for c in rows[0]]
    if mapping is not None and not isinstance(mapping,dict):
        raise ValueError("Ánh xạ cột phải là đối tượng JSON.")
    mapping = mapping or {h: ALIASES[h] for h in headers if h in ALIASES}
    shots, errors = [], []
    for index, row in enumerate(rows[1:]):
        if not any(v is not None and str(v).strip() for v in row):
            continue
        try:
            values = {
                mapping[h]: row[i]
                for i, h in enumerate(headers)
                if h in mapping
                and i < len(row)
                and row[i] is not None
                and mapping[h] != "ignore"
            }
            values.setdefault("title", f"Shot {index + 1:03}")
            values["title"] = str(values["title"])
            start,end=values.pop("start",None),values.pop("end",None)
            if "duration" not in values and start is not None and end is not None:
                def cell_seconds(cell):
                    if hasattr(cell,"hour"):
                        return cell.hour*3600+cell.minute*60+cell.second+cell.microsecond/1_000_000
                    fields = str(cell).strip().replace(",",".").split(":")
                    return sum(float(v)*60**i for i,v in enumerate(reversed(fields)))
                values["duration"]=cell_seconds(end)-cell_seconds(start)
            values.setdefault("duration",3)
            for key in [
                "description",
                "dialogue",
                "speaker",
                "notes",
                "camera",
                "image_prompt",
                "video_prompt",
            ]:
                if key in values:
                    values[key] = str(values[key])
            shots.append(Shot(order=len(shots), **values).model_dump())
        except (ValueError, TypeError) as error:
            errors.append({"row": index + 2, "error": str(error)})
    return {"headers": headers, "mapping": mapping, "shots": shots, "errors": errors}


def seconds(value: str):
    h, m, s = value.replace(",", ".").split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def parse_srt(text: str):
    result = []
    for block in re.split(r"\n\s*\n", text.replace("\r\n", "\n").strip().lstrip("\ufeff")):
        lines = block.splitlines()
        time_index = next((i for i, line in enumerate(lines) if "-->" in line), None)
        if time_index is None:
            if block.strip():
                raise ValueError("Invalid SRT block")
            continue
        start, end = lines[time_index].split("-->")
        result.append(
            Subtitle(
                start=seconds(start.strip()),
                end=seconds(end.strip()),
                text="\n".join(lines[time_index + 1 :]),
            ).model_dump()
        )
    return result


def stamp(value: float, separator=","):
    ms = round(value * 1000)
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02}{separator}{ms:03}"


def subtitles_text(subtitles, vtt=False):
    return (
        ("WEBVTT\n\n" if vtt else "")
        + "\n\n".join(
            f"{i + 1}\n{stamp(s.start, '.' if vtt else ',')} --> {stamp(s.end, '.' if vtt else ',')}\n{s.text}"
            for i, s in enumerate(subtitles)
        )
        + "\n"
    )


def director_import(text: str):
    stripped = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    raw = json.loads(stripped)
    shots = raw.get("shots") if isinstance(raw, dict) else raw
    if not isinstance(shots, list) or not shots or len(shots) > 5000:
        raise ValueError("Expected a nonempty shots array (maximum 5,000)")
    if any(not isinstance(shot, dict) for shot in shots):
        raise ValueError("Mỗi phân cảnh phải là một đối tượng JSON.")
    return [Shot.model_validate({**shot, "order": i}).model_dump() for i, shot in enumerate(shots)]


def director_instruction(script: str):
    schema = json.dumps(Shot.model_json_schema(), ensure_ascii=False)
    return f'Act as a film director. Return only JSON: {{"shots": [...]}}. Each shot must match this schema: {schema}\nUse Vietnamese titles, descriptions and dialogue; English action and camera directions. Preserve character identity and spatial continuity. Use unique IDs and realistic timing. Do not invent media URLs or claim generated assets.\nSCRIPT:\n{script}'

"""Poll one explicitly selected directory for completed local media downloads."""

import hashlib
import os
import stat
from pathlib import Path

from fastapi import APIRouter
from pydantic import Field

from backend import media, storage
from backend.database import get_setting, put_setting
from backend.projects import read_project
from backend.schemas import Record

router = APIRouter(prefix="/api/projects/{project_id}/inbox")
MAX_BYTES = 200 * 1024 * 1024


def entries(project_id):
    folder = get_setting(f"inbox:{project_id}", None)
    if not folder:
        return None, []
    directory = Path(folder)
    if not directory.is_dir() or directory.resolve() != directory:
        raise ValueError("Không mở được thư mục nhận media. Hãy kết nối lại ổ đĩa.")
    results = []
    with os.scandir(directory) as listing:
        for file in listing:
            if Path(file.name).suffix.lower() not in media.EXTENSIONS or not file.is_file(
                follow_symlinks=False
            ):
                continue
            try:
                # Windows directory enumeration can omit the file index needed by fstat.
                info = os.stat(file.path, follow_symlinks=False)
            except FileNotFoundError:
                continue
            if (
                getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
                or not 0 < info.st_size <= MAX_BYTES
            ):
                continue
            fingerprint = f"{directory}/{file.name}:{info.st_size}:{info.st_mtime_ns}:{info.st_ino}"
            key = hashlib.sha256(os.fsencode(fingerprint)).hexdigest()
            results.append({"id": key, "name": file.name, "size": info.st_size, "mtime": info.st_mtime_ns})
    results.sort(key=lambda e: (-e["mtime"], e["name"]))
    return directory, results


@router.get("")
def list_files(project_id: str):
    read_project(project_id)
    directory, files = entries(project_id)
    return {"directory": str(directory) if directory else None, "files": files[:100], "total": len(files)}


@router.post("/select")
def select_folder(project_id: str):
    read_project(project_id)
    folder = storage.pick_directory()
    if folder:
        put_setting(f"inbox:{project_id}", str(folder.resolve()))
    return list_files(project_id)


@router.delete("")
def disconnect(project_id: str):
    read_project(project_id)
    put_setting(f"inbox:{project_id}", None)
    return {"disconnected": True}


class InboxImport(Record):
    id: str = Field(pattern="^[0-9a-f]{64}$")
    shot_id: str | None = None


@router.post("/import")
def import_file(project_id: str, request: InboxImport):
    state = read_project(project_id)
    directory, files = entries(project_id)
    entry = next((f for f in files if f["id"] == request.id), None)
    if not directory or not entry:
        raise ValueError("Tệp vừa thay đổi hoặc đã được di chuyển. Hãy làm mới danh sách.")
    path = directory / entry["name"]
    if path.resolve() != path:
        raise ValueError("Tệp không nằm trực tiếp trong thư mục đã chọn.")
    with path.open("rb") as source:
        info = os.fstat(source.fileno())
        fingerprint = f"{directory}/{entry['name']}:{info.st_size}:{info.st_mtime_ns}:{info.st_ino}"
        if hashlib.sha256(os.fsencode(fingerprint)).hexdigest() != request.id or not stat.S_ISREG(
            info.st_mode
        ):
            raise ValueError("Tệp đang được tải. Hãy đợi và thử lại.")
        data = source.read(entry["size"] + 1)
        if len(data) != entry["size"] or os.fstat(source.fileno()).st_mtime_ns != entry["mtime"]:
            raise ValueError("Tệp vừa thay đổi. Hãy đợi tải xong.")
    return media.attach(state, data, entry["name"], request.shot_id, "download")

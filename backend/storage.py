"""User-selected on-disk media locations. Project documents carry portable logical paths."""

import hashlib
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from uuid import UUID

from backend.core.config import managed_path
from backend.database import get_setting, put_setting
from backend.schemas import Asset, uid


def pick_directory() -> Path | None:
    if sys.platform == "win32":
        # Run the desktop dialog on its own STA thread, away from the HTTP worker.
        script = """
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.Description = 'Chọn thư mục chứa media cho dự án Firefly Studio'
if ($d.ShowDialog() -eq 'OK') { [Console]::Write($d.SelectedPath) }
$d.Dispose()
"""
        try:
            result = subprocess.run(
                ["powershell.exe", "-NoProfile", "-STA", "-Command", script],
                capture_output=True,
                encoding="utf-8",
                check=True,
                timeout=300,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise ValueError("Không mở được hộp chọn thư mục trên máy chạy studio.") from exc
        return Path(result.stdout) if result.stdout else None
    from tkinter import TclError, Tk, filedialog

    try:
        root = Tk()
        root.withdraw()
        try:
            selected = filedialog.askdirectory(parent=root, mustexist=True)
        finally:
            root.destroy()
    except TclError as exc:
        raise ValueError("Chọn thư mục cần phiên làm việc có màn hình.") from exc
    return Path(selected) if selected else None


def bind_directory(project_id: str, parent: Path):
    if not parent.is_dir():
        raise ValueError("Thư mục đã chọn không tồn tại.")
    volume = uid()
    directory = parent.resolve() / f"Firefly-{volume}"
    directory.mkdir()
    put_setting(f"volume:{volume}", str(directory))
    put_setting(f"project-volume:{project_id}", volume)
    return str(directory)


def asset_location(project_id: str, filename: str):
    volume = get_setting(f"project-volume:{project_id}", None)
    return f"volumes/{volume}/{filename}" if volume else f"projects/{project_id}/assets/{filename}"


def asset_path(relative: str) -> Path:
    if not relative.startswith("volumes/"):
        return managed_path(relative)
    parts = relative.split("/")
    if (
        len(parts) != 3
        or str(UUID(parts[1])) != parts[1]
        or str(UUID(Path(parts[2]).stem)) != Path(parts[2]).stem
        or Path(parts[2]).name != parts[2]
    ):
        raise ValueError("Đường dẫn media không hợp lệ.")
    location = get_setting(f"volume:{parts[1]}", None)
    if not location:
        raise ValueError("Không tìm thấy thư mục media đã liên kết.")
    directory = Path(location)
    if not directory.is_dir() or directory.resolve() != directory:
        raise ValueError("Hãy kết nối lại ổ đĩa chứa thư mục media.")
    path = (directory / parts[2]).resolve()
    if path.parent != directory:
        raise ValueError("Tệp nằm ngoài thư mục media.")
    return path


def relink(asset: Asset, data: bytes):
    if len(data) != asset.size or hashlib.sha256(data).hexdigest() != asset.sha256:
        raise ValueError("Tệp không khớp bản gốc (SHA-256). Hãy chọn đúng tệp.")
    target = asset_path(asset.path)
    if target.exists():
        raise ValueError("Tệp đang tồn tại. Không thể ghi đè.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as temp:
        staging = Path(temp.name)
    try:
        staging.write_bytes(data)
        if os.name == "nt":
            staging.rename(target)  # Windows refuses to replace an existing destination.
        else:
            os.link(staging, target)
    except FileExistsError as exc:
        raise ValueError("Tệp đã được liên kết lại.") from exc
    finally:
        staging.unlink(missing_ok=True)

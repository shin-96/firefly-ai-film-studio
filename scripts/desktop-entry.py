import multiprocessing
import os
import sys
from pathlib import Path

import uvicorn

if getattr(sys, "frozen", False):
    # PyInstaller's content directory includes backend + frontend resources.
    import backend.core.config as config

    config.ROOT = Path(sys._MEIPASS)

if __name__ == "__main__":
    multiprocessing.freeze_support()
    from apps.api.main import app

    uvicorn.run(app, host="127.0.0.1", port=int(os.environ.get("FIREFLY_PORT", "8765")), log_level="warning")

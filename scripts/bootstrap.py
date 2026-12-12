import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from apps.api.main import migrate  # noqa: E402
from backend.projects import create_project, list_projects  # noqa: E402
from backend.sample import sample_project  # noqa: E402

migrate()
if not list_projects():
    create_project(sample_project())
print("Database ready. Original 60-shot sample available.")

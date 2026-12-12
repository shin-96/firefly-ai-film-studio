import os
import tempfile

import pytest

# No tests may touch a user's database or media.
TEST_ROOT = tempfile.TemporaryDirectory(prefix="firefly-tests-")
os.environ["FIREFLY_DATA_DIR"] = TEST_ROOT.name

from fastapi.testclient import TestClient  # noqa: E402
from apps.api.main import app  # noqa: E402
from backend.core.config import TOKEN  # noqa: E402
from backend.projects import create_project  # noqa: E402
from backend.sample import sample_project  # noqa: E402
from backend.schemas import uid  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app, headers={"Authorization": f"Bearer {TOKEN}"}) as client:
        yield client
    from backend.database import engine

    engine.dispose()


@pytest.fixture
def project(client):
    p = sample_project()
    p.id = uid()
    return create_project(p)

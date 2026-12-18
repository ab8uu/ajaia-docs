import os
import tempfile
from pathlib import Path

# Point the app at a throwaway SQLite file before it is imported.
_TMP_DB = Path(tempfile.mkdtemp()) / "test.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP_DB.as_posix()}"
os.environ["FRONTEND_DIST"] = str(Path(tempfile.mkdtemp()) / "missing")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import DEMO_PASSWORD  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.rate_limit import login_limiter  # noqa: E402
from app.seed import init_db  # noqa: E402


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    init_db(engine)
    login_limiter.reset()
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def login(client):
    """Return auth headers for a seeded user: login('bob')."""

    def _login(name: str) -> dict[str, str]:
        response = client.post("/api/auth/login", json={"email": f"{name}@ajaia.test", "password": DEMO_PASSWORD})
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}

    return _login

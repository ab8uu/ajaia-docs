"""Runtime settings, read from environment variables with safe local defaults."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

# SQLite locally; set DATABASE_URL to a Postgres URL in production.
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'ajaia_docs.db'}")
if DATABASE_URL.startswith("postgres://"):
    # Some hosts still hand out the legacy scheme; SQLAlchemy needs the driver name.
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

# Used to sign session tokens. Must be overridden in production.
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-change-me")
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", str(60 * 60 * 12)))

# Upload limits
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(2 * 1024 * 1024)))  # 2 MB
ALLOWED_UPLOAD_EXTENSIONS = (".txt", ".md", ".docx")

# Document limits
MAX_TITLE_LENGTH = 200
MAX_CONTENT_BYTES = 1024 * 1024  # 1 MB of HTML per document

# Built React app, served by FastAPI in production (single deployable unit).
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist")))

# Seeded demo accounts so reviewers can test sharing without signing up.
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "demo1234")
SEED_USERS = [
    ("alice@ajaia.test", "Alice Khan"),
    ("bob@ajaia.test", "Bob Martin"),
    ("carol@ajaia.test", "Carol Diaz"),
]

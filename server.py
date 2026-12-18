"""Vercel entry point: Vercel finds this FastAPI `app` and runs it as a serverless function.

The frontend is built into public/ at deploy time and served by FastAPI.
"""

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "backend"))
# The build copies the React app to public/; FastAPI serves it (and the SPA routes).
if (HERE / "public" / "index.html").is_file():
    os.environ.setdefault("FRONTEND_DIST", str(HERE / "public"))

from app.db import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import init_db  # noqa: E402

# Serverless platforms may not run startup events, so make sure tables and demo
# accounts exist when the function loads. Safe to repeat: seeding is idempotent.
init_db(engine)

__all__ = ["app"]

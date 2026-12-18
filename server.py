"""Vercel entry point: Vercel finds this FastAPI `app` and runs it as a serverless function.

The frontend is built into public/ at deploy time and served by Vercel's CDN.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))

from app.db import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import init_db  # noqa: E402

# Serverless platforms may not run startup events, so make sure tables and demo
# accounts exist when the function loads. Safe to repeat: seeding is idempotent.
init_db(engine)

__all__ = ["app"]

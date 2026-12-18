"""Application entry point: API plus the built frontend as one deployable unit."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import FRONTEND_DIST
from app.db import engine
from app.observability import RequestIdMiddleware, configure_logging
from app.routes import router
from app.seed import init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging()
    init_db(engine)
    yield


app = FastAPI(title="Ajaia Docs", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(RequestIdMiddleware)
app.include_router(router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


if FRONTEND_DIST.is_dir():

    class ImmutableStaticFiles(StaticFiles):
        """Built assets have content hashes in their names, so browsers may cache them forever."""

        async def get_response(self, path, scope):  # type: ignore[no-untyped-def]
            response = await super().get_response(path, scope)
            if response.status_code == 200:
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return response

    app.mount("/assets", ImmutableStaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found.")
        # Serve real files (favicon etc.) and fall back to index.html for client routes.
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and FRONTEND_DIST.resolve() in candidate.parents:
            return FileResponse(candidate)
        # index.html must always be revalidated so new deploys are picked up immediately.
        return FileResponse(FRONTEND_DIST / "index.html", headers={"Cache-Control": "no-cache"})

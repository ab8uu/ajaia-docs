#!/usr/bin/env sh
# Deploys the committed code (HEAD) to a free Hugging Face Gradio Space.
#   sh scripts/deploy-hf.sh <hf-username>/<space-name>
# Gradio Spaces run any Python web app from app.py on port 7860, so FastAPI runs
# as is. The frontend is built here, since the Space has no Node.js.
# The Space needs the secrets DATABASE_URL and SECRET_KEY (Settings → Variables and secrets).
set -eu
SPACE="${1:?usage: deploy-hf.sh <user>/<space>}"
ROOT="$(git rev-parse --show-toplevel)"
OUT="$(mktemp -d)"

(cd "$ROOT/frontend" && npm run build >/dev/null)
git clone -q --depth 1 "https://huggingface.co/spaces/$SPACE" "$OUT"
# Keep the Space's own settings header (sdk, sdk_version, ...) from its README.
awk 'NR==1 && /^---$/ {h=1} h {print} h && NR>1 && /^---$/ {exit}' "$OUT/README.md" > "$OUT.header"
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +

mkdir -p "$OUT/backend" "$OUT/frontend"
git -C "$ROOT" archive HEAD backend/app | tar -x -C "$OUT"
cp -r "$ROOT/frontend/dist" "$OUT/frontend/dist"
{ cat "$OUT.header"; printf '\n'; cat "$ROOT/README.md"; } > "$OUT/README.md"

cat > "$OUT/requirements.txt" <<'REQ'
fastapi>=0.115
uvicorn[standard]>=0.30
sqlalchemy>=2.0
pydantic>=2.7
python-multipart>=0.0.9
nh3>=0.2.17
markdown>=3.6
mammoth>=1.8
markdownify>=0.13
psycopg[binary]>=3.2
REQ

cat > "$OUT/app.py" <<'PY'
"""Hugging Face Space entry point: serves the Ajaia Docs API and built frontend on port 7860."""

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "backend"))  # the `app` package lives in backend/
os.environ.setdefault("FRONTEND_DIST", str(HERE / "frontend" / "dist"))

import uvicorn  # noqa: E402

if __name__ == "__main__":
    # app_dir: uvicorn puts this folder first on the import path, otherwise this
    # file (also called "app") would hide the backend's `app` package.
    uvicorn.run(
        "app.main:app",
        app_dir=str(HERE / "backend"),
        host="0.0.0.0",
        port=7860,
        proxy_headers=True,
        forwarded_allow_ips="*",
    )
PY

cd "$OUT"
git add -A
git -c user.name=ab8uu -c user.email=imran.abdulrehman108@gmail.com commit -q -m "Deploy $(git -C "$ROOT" rev-parse --short HEAD)"
git push -q origin HEAD
echo "Pushed. Build log: https://huggingface.co/spaces/$SPACE?logs=container"

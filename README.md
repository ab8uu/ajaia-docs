# Ajaia Docs

A lightweight collaborative document editor: create and format documents, import
files, and share them with teammates as viewers or editors.

**Live app:** _LIVE_URL_ (free tier: the first request after idle can take ~50 s to wake up)

## Demo accounts

All passwords are `demo1234`. The login screen also has one-click buttons.

| User  | Email              | Seeded access                                  |
|-------|--------------------|------------------------------------------------|
| Alice | `alice@ajaia.test` | Owns "Welcome to Ajaia Docs"                   |
| Bob   | `bob@ajaia.test`   | Editor on the welcome document                 |
| Carol | `carol@ajaia.test` | Viewer on the welcome document                 |

**Two-minute sharing check:** sign in as Alice → create a document → **Share** →
`carol@ajaia.test`, "Can view" → sign out → sign in as Carol → the document is under
**Shared with me**, marked *View only*, with no toolbar.

## Features

| Area | What works |
|------|------------|
| Documents | Create, rename (click the title), edit, delete, reopen. Autosave about 1 s after you stop typing, with a visible save status |
| Formatting | Bold, italic, underline, headings (H1, H2), bulleted and numbered lists, undo/redo, keyboard shortcuts |
| File import | **`.txt`, `.md` and `.docx` (up to 2 MB)** become a new editable document; headings, lists and emphasis are kept. Other types are rejected with a clear message |
| Sharing | Owner shares by email as **Viewer** or **Editor**, changes roles, removes access. "My documents" and "Shared with me" are listed separately with access badges |
| Persistence | SQLite locally, Postgres in production. Formatting is stored as sanitised HTML |
| Safety | Concurrent-edit protection (a stale save gets a clear conflict message instead of overwriting), HTML sanitising, rate limiting of failed sign-ins, request IDs on every response |
| Stretch | Export a document to Markdown |

## Run locally

Requirements: Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js 20+.

```bash
# 1. Build the frontend
cd frontend
npm install
npm run build

# 2. Start the app (API + built frontend) on http://localhost:8000
cd ../backend
uv sync
uv run uvicorn app.main:app --port 8000
```

The SQLite database (`backend/ajaia_docs.db`) and demo accounts are created on first start.
Delete the file to reset.

**Frontend hot reload (optional):** keep the backend running and run `npm run dev` in
`frontend/`, then open http://localhost:5173. Vite proxies `/api` to port 8000.

## Tests

```bash
cd backend && uv run pytest              # 16 API tests: sharing rules, conflicts, import, sanitising
cd backend && uv run ruff check .        # lint

# Browser tests (needs the app running on port 8000, see above)
cd frontend && npx playwright install chromium && npx playwright test
```

GitHub Actions runs all three suites on every push (`.github/workflows/ci.yml`).

## Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | local SQLite file | Postgres URL in production |
| `SECRET_KEY` | dev value | Signs session tokens. **Set in production** |
| `DEMO_PASSWORD` | `demo1234` | Password for seeded accounts |

## Deployment

One Docker image (`Dockerfile`) builds the React app and serves it from FastAPI, so
the product is a single service with no CORS setup. It runs on Render's free tier
(`render.yaml`) with a free Neon Postgres database, so reviewers pay for nothing.

## Project layout

```
backend/app/
  routes.py      HTTP API
  access.py      all permission rules in one place (owner / editor / viewer)
  content.py     HTML sanitising, file import, Markdown export
  models.py      users, documents, shares
  security.py    password hashing and signed tokens
  rate_limit.py, observability.py
backend/tests/   pytest API tests
frontend/src/
  pages/         Login, DocumentList, EditorPage
  components/    Toolbar, ShareDialog, Header
  api.ts         typed API client with readable errors
frontend/e2e/    Playwright browser tests
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for decisions and trade-offs and
[AI_WORKFLOW.md](AI_WORKFLOW.md) for how AI tools were used.

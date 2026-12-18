# Ajaia Docs

A lightweight collaborative document editor: create and format documents, import
files, and share them with teammates as viewers or editors.

**Live app:** https://ajaia-docs-ten-jet.vercel.app  
**Source:** https://github.com/ab8uu/ajaia-docs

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
| Documents | Create, rename (click the title), edit, delete (with confirmation), reopen. Autosave about 1 s after you stop typing, **Ctrl+S** to save now, and a save status that is always visible |
| Formatting | Bold, italic, underline, strikethrough, headings (H1, H2), bulleted and numbered lists, quotes, undo/redo, keyboard shortcuts (press **?** for the list) |
| File import | **`.txt`, `.md` and `.docx` (up to 2 MB)** become a new editable document, through the button or by **dragging a file onto the page**. Headings, lists and emphasis are kept. Other types and oversized files are rejected with a clear message |
| Sharing | The owner shares by email as **Viewer** or **Editor**, changes roles and removes access. Documents carry *Owned by me* / *Can edit* / *View only* badges, with filters for **Owned by me** and **Shared with me** |
| Richer editing | **Checklists**, highlight, links (Ctrl+K), text alignment, an **outline** of headings to jump around long documents |
| Version history | Every document keeps its history (saves grouped per person and session). Preview any version and **restore** it; the restore is itself recorded |
| Templates | Start from Meeting notes, Project brief, Weekly update or To-do list |
| Finding work | **Star** documents to pin them, a **Starred** filter, search across titles, owners and document text, text previews and "Edited 5 minutes ago by Bob" |
| Accounts and settings | **Create an account**, change your display name and password, choose editor font, page width and spell check (saved to your account), and light / dark / system theme |
| Convenience | **Make a copy** (a viewer can make their own editable copy), **Download as Markdown**, **print or save as PDF**, copy link |
| Database | **SQLite** locally (zero setup), **PostgreSQL** (Neon) in production. Tables: `users`, `documents`, `document_shares`, `document_versions`, `document_stars` (see ARCHITECTURE.md) |
| Safety | Concurrent-edit protection (a stale save gets a clear warning instead of overwriting), HTML sanitising, rate limiting of failed sign-ins, request IDs on every response |
| Accessibility | WCAG 2.2 AA: keyboard operable throughout, visible focus, skip link, screen reader labels and live status messages, contrast checked in both themes by automated axe-core tests |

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
cd backend && uv run pytest              # 39 API tests: sharing rules, conflicts, history, accounts, sanitising
cd backend && uv run ruff check .        # lint
cd frontend && npm run lint && npx tsc -b # lint and type check

# 35 browser tests: every feature end to end, plus WCAG 2.2 AA scans (axe-core) in
# light and dark mode. Needs the app running on port 8000 (see above).
cd frontend && npx playwright install chromium && npx playwright test
# (or use an installed browser: PW_CHANNEL=msedge npx playwright test)
```

GitHub Actions runs all of these on every push (`.github/workflows/ci.yml`).

## Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | local SQLite file | Postgres URL in production |
| `SECRET_KEY` | dev value | Signs session tokens. **Set in production** |
| `DEMO_PASSWORD` | `demo1234` | Password for seeded accounts |

## Deployment

The live app runs on **Vercel's free Hobby plan** (`vercel.json`, entry point `server.py`)
with a free **Neon** Postgres database in the same region (Singapore). FastAPI serves
both the API and the built React app from one URL, so there is no CORS setup. Nothing
needs a paid plan or a card.

Database changes are applied on start-up: new tables are created and the two columns
added since the first release are added in place (`app/seed.py`), so an existing
database keeps its data.

A `Dockerfile` is also included for any container host (`render.yaml` describes a
Render setup, which now needs a card on file, so Vercel is used instead).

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
  app/           App shell, routing, layout
  features/      auth, documents (list, import), editor (toolbar, autosave), sharing
  shared/ui/     Button, TextField, Dialog, Menu, Alert, Toast, Avatar
  shared/lib/    typed API client, date/number formatting, hooks
frontend/e2e/    Playwright browser tests and accessibility scans
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for decisions and trade-offs and
[AI_WORKFLOW.md](AI_WORKFLOW.md) for how AI tools were used.

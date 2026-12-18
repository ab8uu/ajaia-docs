# Submission: Ajaia Docs

| Item | Where |
|------|-------|
| Live app | _LIVE_URL_ |
| Source code | this folder (also on GitHub: _REPO_URL_) |
| Setup and run instructions | [README.md](README.md) |
| Architecture note | [ARCHITECTURE.md](ARCHITECTURE.md) |
| AI workflow note | [AI_WORKFLOW.md](AI_WORKFLOW.md) |
| Walkthrough video | [VIDEO_URL.txt](VIDEO_URL.txt) |
| Screenshots | [screenshots/](screenshots/) |

## Test accounts

Password for all: `demo1234` (one-click buttons on the login screen)

- `alice@ajaia.test`: owns the welcome document
- `bob@ajaia.test`: editor on it
- `carol@ajaia.test`: viewer on it

## Status

**Working end to end:** sign in; create, rename, edit, autosave, reopen and delete
documents; bold, italic, underline, strikethrough, H1/H2, bulleted and numbered lists,
quotes; import of `.txt`, `.md` and `.docx` (button or drag and drop); sharing as viewer
or editor, changing roles and removing access; owned and shared documents marked and
filterable; search; make a copy; Markdown download; dark mode; persistence in a
PostgreSQL database; protection against conflicting edits; WCAG 2.2 AA accessibility.

**Deliberately not built:** real-time co-editing, sign-up and password reset, images and
attachments, PDF import (reasons in ARCHITECTURE.md).

**Next, with another 2–4 hours:** version history with restore, comments on selected
text, and live "who is viewing" presence.

## Tests

- `backend/tests`: 19 pytest API tests
- `frontend/e2e`: 21 Playwright browser tests covering every feature, plus axe-core
  WCAG 2.2 AA scans of every screen in light and dark mode
- `.github/workflows/ci.yml`: lint, type check, API tests and browser tests on every push

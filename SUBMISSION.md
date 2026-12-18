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
documents; bold, italic, underline, H1/H2, bulleted and numbered lists; import of
`.txt`, `.md` and `.docx` as new documents; sharing as viewer or editor, changing roles and
removing access; separate "My documents" and "Shared with me" lists; persistence in
Postgres; protection against conflicting edits; Markdown export.

**Deliberately not built:** real-time co-editing, sign-up and password reset, images and
attachments, PDF import (reasons in ARCHITECTURE.md).

**Next, with another 2–4 hours:** version history with restore, comments on selected
text, and live "who is viewing" presence.

## Tests

- `backend/tests`: 15 pytest API tests
- `frontend/e2e`: 3 Playwright browser tests
- `.github/workflows/ci.yml`: lint, type check, API tests and browser tests on every push

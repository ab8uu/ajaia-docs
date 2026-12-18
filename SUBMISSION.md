# Submission: Ajaia Docs

| Item | Where |
|------|-------|
| Live app | https://ajaia-docs-ten-jet.vercel.app |
| Source code | this folder (also on GitHub: https://github.com/ab8uu/ajaia-docs) |
| Setup and run instructions | [README.md](README.md) |
| Architecture note | [ARCHITECTURE.md](ARCHITECTURE.md) |
| AI workflow note | [AI_WORKFLOW.md](AI_WORKFLOW.md) |
| Walkthrough video | https://www.loom.com/share/b33cc088e9e74c358a7ed6677e0e4eeb (3.5 min, captioned) |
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
PostgreSQL database; protection against conflicting edits; WCAG 2.2 AA accessibility;
version history with restore; stars; templates; checklists, highlight, links, alignment
and an outline; print to PDF; sign-up; and a settings page (name, password, editor
preferences saved to the account, light/dark and five colour themes); password strength
rules with a live meter.

**Deliberately not built:** real-time co-editing, password reset by email, images and
attachments, PDF import (reasons in ARCHITECTURE.md).

**Next, with another 2–4 hours:** comments on selected text, live "who is viewing" presence, and real-time co-editing (Yjs).

## Tests

- `backend/tests`: 48 pytest API tests
- `frontend/e2e`: 36 Playwright browser tests covering every feature, plus axe-core
  WCAG 2.2 AA scans of every screen in light and dark mode
- `.github/workflows/ci.yml`: lint, type check, API tests and browser tests on every push

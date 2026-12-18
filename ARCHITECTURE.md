# Architecture note

## What I prioritised

The brief asks for depth in a few areas over shallow coverage. I chose:

1. **A reliable editing loop.** Create → format → autosave → reload must never lose
   work or formatting. This is the core of a document product.
2. **Correct sharing.** Access control is where a "simple" feature becomes a real bug
   (a viewer who can edit, or a stranger who can read). All rules live in one module
   and are tested through the API.
3. **A shippable, testable build.** One URL, seeded accounts, no paid services.

## Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Editor | TipTap (ProseMirror) | Mature rich-text engine; building one by hand is not a good use of a 6-hour timebox |
| Frontend | React, TypeScript, Vite, Tailwind | Fast to build, typed API client |
| Backend | FastAPI, SQLAlchemy | Validation through Pydantic, simple dependency-based auth |
| Storage | SQLite locally, Postgres (Neon) in production | Zero setup locally; a real managed database when deployed (serverless hosts have no persistent disk) |
| Deploy | Vercel (free) + Neon Postgres, same region | FastAPI serves the built frontend: one URL, no CORS, free. A Dockerfile is kept for container hosts |

## Database

Three tables, created on first start (SQLite file locally, PostgreSQL in production via
`DATABASE_URL`):

| Table | Columns | Notes |
|-------|---------|-------|
| `users` | id, email (unique), name, password_hash | Seeded demo accounts |
| `documents` | id, owner_id → users, title, content (HTML), version, created_at, updated_at | `version` drives conflict detection |
| `document_shares` | id, document_id → documents, user_id → users, role (`viewer` / `editor`) | Unique per document and user; deleted with the document |
| `document_versions` | id, document_id, author_id, title, content, reason, created_at, updated_at | Version history; at most 50 per document |
| `document_stars` | id, document_id, user_id | A user's personal bookmarks |

`users` also has `preferences` (JSON text: editor font, page width, spell check) and
`documents` has `last_edited_by_id`. Both were added after the first release; start-up
adds them in place, so the live database kept its data (tested against an old schema).

**Version history.** Autosave runs about once a second while typing, so a snapshot per
save would be useless noise. Saves by the same person within 10 minutes update one
snapshot; a different person, a gap, a restore or a copy starts a new one. Restoring
writes a new "restored" entry rather than deleting anything, needs edit access, and uses
the same version check as saving, so it cannot silently overwrite someone's newer work.

**Accounts.** Anyone can create an account. The three demo accounts cannot change their
password (every reviewer shares them). The share box only suggests the demo accounts and
people you already work with, never the full user list, which would expose every
registered email.

The document list loads owners with one extra query (`selectinload`) rather than one per
row. Timestamps are stored in UTC and always sent with a time zone.

## Key decisions

**Content stored as sanitised HTML.** TipTap reads and writes HTML, and the importers
(Markdown, `.docx` via mammoth) also produce HTML, so there is one format throughout.
Shared documents render in other people's browsers, so every save and import passes
through an allow-list sanitiser (`nh3`) limited to the tags the editor can produce.
Trade-off: TipTap's JSON would be easier for structured features like comments. HTML
was simpler for import and export within the timebox.

**Permission model.** `owner` (everything), `editor` (read, edit, rename), `viewer`
(read). People without access get **404, not 403**, so document IDs do not reveal what
exists. Only owners share, change roles, or delete. The rules sit in `access.py`, and
every endpoint goes through `load_document(..., need="read" | "edit" | "own")`.

**Concurrent edits.** Each document has a `version` that increases on every save. The
client sends the version it edited; an older one gets **409 Conflict** and a banner
offering to load the latest version. Without this, two editors' autosaves silently
overwrite each other. This is *not* real-time collaboration (see below), but it makes
the shared-editing model safe.

**Autosave.** Saves are debounced (800 ms) and merged, the status is always visible
("Saving…", "All changes saved", errors), failed saves are retried on the next edit,
and closing the tab with unsaved changes asks for confirmation.

**Auth.** Seeded accounts with PBKDF2-hashed passwords and stateless HMAC-signed
tokens (standard library only). Failed sign-ins are rate limited (10 a minute per IP); successful ones are not, so switching demo accounts is never blocked.
This shows the intent of real auth without spending the timebox on sign-up, password
reset or OAuth.

**Frontend structure.** Feature folders (`auth`, `documents`, `editor`, `sharing`) on
top of a small set of shared components, the same layout as my earlier FinBot project.
Server data goes through React Query; the editor page loads the document once and then
owns it, so a background refetch can never replace what you are typing.

**Accessibility (WCAG 2.2 AA).** Native `<dialog>` for modals (focus trap and Escape
for free), the WAI-ARIA toolbar and menu-button patterns (arrow keys, Home/End),
labels on every control, status messages in live regions, focus moved to the page
heading after navigation, a skip link, reduced-motion support and 24 px minimum
targets. Dates and numbers use the browser's locale (`Intl`). axe-core scans every
screen in both themes in the browser tests.

**Loading speed.** The editor (TipTap, the largest dependency) is a separate bundle that
loads only when a document is opened. Responses are gzip-compressed, hashed assets are
cached for a year, and `index.html` is never cached, so a new deploy is picked up at once.

**Operability.** Every response has an `X-Request-ID`, each API request is logged with
its ID, status and duration, and unexpected errors return a friendly message plus the
request ID instead of a stack trace.

## What I deliberately left out

| Cut | Why | Next step |
|-----|-----|-----------|
| Real-time co-editing (live cursors, merging) | Needs CRDTs (Yjs) and WebSockets: days, not hours | Yjs + `y-prosemirror` over a WebSocket provider |
| Sign-up, password reset, OAuth | Not the point of the exercise | Hosted identity provider |
| Attachments, images, tables | Storage and editor scope | Object storage (S3) + TipTap extensions |
| PDF import | Unreliable text extraction for layout-heavy files | `pdfplumber` with a "best effort" warning |
| Database migrations | `create_all` is enough for one schema version | Alembic before the first schema change |

## With another 2–4 hours

1. **Version history**: store a snapshot per save batch and allow restore. The
   `version` column is already in place.
2. **Comments** on selected text.
3. Real-time presence ("Bob is viewing") as a first step towards co-editing.

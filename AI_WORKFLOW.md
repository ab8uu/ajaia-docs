# AI workflow note

> DRAFT: edit this so it describes your own process and decisions in your own words.

## Tools

- **Claude Code** (Claude, in the terminal): planning, writing most of the code, running
  tests and the linter, and drafting documentation.
- **Playwright**: driving a real browser to check the main flow, and recording the
  walkthrough video.

## Where AI materially sped things up

- **Boilerplate across many files**: SQLAlchemy models, Pydantic schemas, the typed API
  client and the React screens were generated in minutes, so the timebox went on
  behaviour, not typing.
- **Library knowledge**: TipTap's API (toolbar state with `useEditorState`, loading
  content without triggering a save), `mammoth` for `.docx`, `nh3` for sanitising.
- **Tests**: turning a rule ("a viewer can read but not write") into an API test took
  seconds, which made it cheap to cover every permission case.

## What I changed or rejected

- **Email validation.** The first version used Pydantic's `EmailStr`, which rejects the
  reserved `.test` domain used by the seeded accounts. Every test failed. Replaced with a
  simple format check, since no email is ever sent.
- **API routes swallowed by the frontend.** The catch-all route that serves the React app
  also answered unknown `/api/...` URLs with the HTML page, which would hide API errors.
  Added an explicit 404 for `/api/` paths.
- **Duplicate editor extension.** The plan added TipTap's Underline extension, but
  TipTap v3's StarterKit already includes it. Removed to avoid a duplicate-extension
  warning.
- **Concurrent edits.** The first design let the last autosave win. On review, two editors
  on one shared document could silently overwrite each other, so I added a document
  `version` and a 409 conflict response with a clear message. This came from a lesson in
  my previous project (FinBot), where I learned to design for the failure case first.
- **Text encoding.** An AI-run edit script saved a file in the wrong encoding and broke the
  "…" character. Caught by checking every changed file, then rewritten as UTF-8.
- **Toolbar accessibility.** The browser test could not find the Bold button: the generated
  buttons were labelled only "B", "I", "U", which is also what a screen reader would
  announce. Added proper accessible names ("Bold (Ctrl+B)", "Heading 1" and so on).
- **Phantom save on open.** Reviewing screenshots, I noticed "Unsaved changes…" on a
  document nobody had touched. TipTap's `setEditable()` fires an update event by default,
  which triggered a save and bumped the version (a source of false conflict warnings).
  Fixed, and added a browser-test check that opening a document leaves it "saved".
- **Rate limiter design.** The generated limiter counted *every* login, so the browser
  tests (and a reviewer switching demo accounts) got locked out. The purpose is to stop
  password guessing, so I changed it to count only failed attempts, with a test for each
  behaviour.
- **Lint findings** (enum style, FastAPI `File()` default) fixed instead of suppressed.

## How I verified correctness, UX and reliability

- **16 API tests** (pytest) for the riskiest logic: every sharing role, revoking access,
  strangers getting 404, forged tokens, stale-save conflicts, sanitising of `<script>`
  and event handlers, each import format, rejected file types, and rate limiting.
- **Browser tests** (Playwright): create → format → reload (formatting kept) → share →
  sign in as the viewer (read-only, no toolbar); Markdown import; rejected file type.
- **Manual checks** in the browser of every flow in the walkthrough, including error
  states (empty title, unsupported file, signing in with a wrong password).
- **Ruff** lint and format checks, and a strict TypeScript build. CI runs all of them.
- I read every generated file before keeping it, and changed what did not match the
  behaviour I wanted.

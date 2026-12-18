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
- **Dark mode hid the document text.** The accessibility scan passed, but only because it
  checked an empty document. Screenshots showed dark text on the dark page: the typography
  plugin's colour settings were overriding the theme. Fixed the CSS, and the scan now also
  checks a document with real content in both themes.
- **Stale document on reopen.** Edit, go back, reopen: the editor showed the cached older
  copy, and the next save hit a false conflict. The editor now always fetches a fresh copy
  when a document is opened. A browser test covers this sequence.
- **"5 hours ago" for a document saved just now.** SQLite drops the time zone, so the
  browser read UTC times as local time. The API now always sends times in UTC with a
  zone, with a test.
- **Deployment.** Render and Hugging Face both turned out to need a card or a paid plan.
  Moved to Vercel's free plan. The first deploy failed because a custom install command
  replaced Vercel's Python install; found from the logs, not guessed.
- **Slow live site.** Each database query took ~670 ms. A `Server-Timing` header showed
  the time was in the app, not the network: the server ran in the US while the database
  was in Singapore. Moved the server next to the database and removed an extra
  round trip per request.
- **History left behind after delete.** A test showed that deleting a document kept its
  versions in SQLite (which ignores database cascades by default). The app now deletes
  them itself, so it works on any database.
- **Checkboxes too small to tap.** The accessibility scan flagged checklist boxes under
  WCAG 2.2's 24 px minimum; enlarged.
- **Every user's email was listed** in the share suggestions once sign-up existed.
  Limited to demo accounts and existing collaborators, with a test.
- **Clearing the title brought back an older name** instead of the one just typed. Fixed,
  with a test that also checks an empty title is never saved.

## How I verified correctness, UX and reliability

- **39 API tests** (pytest) for the riskiest logic: every sharing role, revoking access,
  strangers getting 404, forged tokens, stale-save conflicts, sanitising of `<script>`
  and event handlers, each import format, rejected file types, and rate limiting.
- **35 browser tests** (Playwright) that use the app the way a person would: every
  formatting option kept after reload, rename, reopen, Ctrl+S, copy, download, delete,
  import by button and by drag and drop, rejected and oversized files, search and
  filters, sharing, changing and removing access, the viewer's read-only view, two people
  editing at once, sign-in errors, dark mode, and keyboard-only use.
- **Accessibility**: axe-core scans every screen for WCAG 2.2 A/AA problems in light and
  dark mode.
- **Screenshots reviewed by eye** in both themes after each change. This caught the dark
  mode bug that the automated checks missed.
- **Manual checks** in the browser of every flow in the walkthrough, including error
  states (empty title, unsupported file, signing in with a wrong password).
- **Ruff** lint and format checks, and a strict TypeScript build. CI runs all of them.
- I read every generated file before keeping it, and changed what did not match the
  behaviour I wanted.

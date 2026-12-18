# AI workflow note

## What I used

I built this with **Claude Code** (Claude running in my terminal) as my main tool. I used
it to plan the work, write most of the code, run the tests and the linter, and draft the
docs. I also used **Playwright** to test the app in a real browser and to record the
walkthrough video.

My job was mostly deciding what to build, reviewing what the AI produced, testing it, and
pushing back when something was wrong. I read the code before keeping it, and a lot of
the time that went into this project was spent finding and fixing problems.

## Where AI saved me the most time

- **Repetitive code.** The database models, request and response schemas, the API client
  and the React screens are a lot of similar code across many files. Getting a first
  version in minutes meant I could spend the timebox on how the app behaves.
- **Libraries I hadn't used much.** TipTap (the editor), `mammoth` for reading `.docx`
  files and `nh3` for cleaning HTML. Asking was faster than reading every doc page,
  but I still checked the results by running them.
- **Tests.** Turning a rule like "a viewer can read but not edit" into a test took
  seconds, so I could cover every permission case instead of just a few.

## What I caught, changed or rejected

These are the problems I found while reviewing and testing. Most came from the AI's first
attempt being reasonable but wrong in a way that only showed up when I actually used the
app.

**Correctness**
- **Last save wins.** The first design let two editors silently overwrite each other's
  work. I added a version number on each document so a stale save gets a clear conflict
  message instead. I'd learned from my FinBot project to think about the failure case
  first, so this was the first thing I checked.
- **Emails rejected.** Pydantic's `EmailStr` refuses the `.test` domain my demo accounts
  use, so every test failed. Since the app never sends email, I replaced it with a simple
  format check.
- **Unknown API URLs returned the web page.** The route that serves the React app also
  answered bad `/api/...` requests with HTML, which would hide real errors. Added a
  proper 404.
- **Opening a document "changed" it.** Screenshots showed "Unsaved changes" on a document
  nobody had touched. The editor fired an update event on load, which saved and bumped
  the version and caused false conflict warnings. Fixed, and added a test for it.
- **Reopening showed an old copy.** Edit, go back, reopen: the editor showed a cached
  version and the next save conflicted. It now always loads a fresh copy.
- **Wrong times.** A document saved a minute ago said "5 hours ago" because SQLite drops
  the time zone. The API now always sends UTC times with the zone.
- **Clearing the title brought back an older name.** Fixed, with a test that an empty
  title is never saved.
- **Deleting a document left its history behind** in SQLite, which ignores database
  cascades by default. The app now deletes it itself so it works on any database.

**Security**
- **The login limiter locked out real users.** It counted every login, so switching
  between demo accounts got blocked. The point is to stop password guessing, so it now
  counts only failed attempts.
- **Everyone's email was visible.** Once I added sign-up, the share box suggested every
  registered user. I limited it to the demo accounts and people you already work with.

**Accessibility and design**
- **Toolbar buttons were labelled "B", "I", "U"**, which is also what a screen reader
  would say. I noticed when my browser test couldn't find the Bold button. They now have
  proper names like "Bold (Ctrl+B)".
- **Dark mode hid the document text.** The automated accessibility check passed only
  because it ran on an empty document. I spotted it in the screenshots. Fixed the CSS and
  made the check use a document with real content in both themes.
- **Checklist boxes were too small to tap** under WCAG 2.2's 24 px rule. Enlarged.

**Deployment**
- **Hosting.** Render and Hugging Face both turned out to need a card or a paid plan, and
  reviewers shouldn't need anything paid, so I moved to Vercel's free plan. The first
  deploy failed; I found the cause in the build logs (a custom install step skipped the
  Python packages).
- **The live site was slow** (about 670 ms per database query). I added a timing header
  to see where the time went: the server was in the US and the database in Singapore.
  Moving the server to Singapore brought requests down to around 10 ms.

**Smaller things:** a file saved with the wrong text encoding (broke the "…" character),
a duplicate editor extension, and lint warnings that I fixed rather than switched off.

## How I checked it works

- **48 API tests** (pytest) for the risky logic: every sharing role, removing access,
  strangers getting "not found", fake tokens, save conflicts, version history, accounts
  and passwords, stripping `<script>` from saved content, each import format, and rate
  limiting.
- **36 browser tests** (Playwright) that use the app like a person would: formatting
  surviving a reload, rename, import by button and drag and drop, rejected files, search
  and filters, sharing and changing access, the read-only view, two people editing at
  once, settings, dark mode, and keyboard-only use.
- **Accessibility scans** (axe-core) on every screen for WCAG 2.2 AA, in light and dark
  mode.
- **Looking at screenshots myself** after each change, in both themes. This caught the
  dark mode bug that the automated checks missed.
- **Using it by hand**, including the error cases (empty title, wrong file type, wrong
  password), and running the browser tests against the live site.
- **Lint and type checks** (Ruff, strict TypeScript). GitHub runs everything on every push.

// Records the captioned walkthrough video against the live app.
//   cd frontend && PW_CHANNEL=msedge node ../video/record.mjs
// Output: video/out/walkthrough.webm (1280x720). Documents it creates are cleaned up by
// video/cleanup.py afterwards, so the live database stays tidy for reviewers.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, 'out')
const fixture = path.join(here, '..', 'frontend', 'e2e', 'fixtures', 'launch-checklist.md')
const BASE = process.env.VIDEO_BASE_URL ?? 'https://ajaia-docs-ten-jet.vercel.app'
mkdirSync(out, { recursive: true })
// Playwright is installed in frontend/; load it from there.
const { chromium } = createRequire(new URL('../frontend/package.json', import.meta.url))('@playwright/test')

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL })
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: out, size: { width: 1280, height: 720 } },
  colorScheme: 'light',
})
const page = await context.newPage()
const wait = (ms) => page.waitForTimeout(ms)

/** Caption bar at the bottom of the screen; survives in-app navigation, re-added after reloads. */
async function caption(text, ms = 4200) {
  await page.evaluate((t) => {
    let bar = document.getElementById('walkthrough-caption')
    if (!bar) {
      bar = document.createElement('div')
      bar.id = 'walkthrough-caption'
      Object.assign(bar.style, {
        position: 'fixed', left: '50%', bottom: '28px', transform: 'translateX(-50%)', zIndex: 2147483647,
        maxWidth: '1000px', padding: '14px 24px', borderRadius: '14px', background: 'rgba(12,22,34,0.9)',
        color: '#fff', font: '500 21px/1.4 "Segoe UI", system-ui, sans-serif', textAlign: 'center',
        boxShadow: '0 10px 30px rgba(0,0,0,.35)', pointerEvents: 'none', transition: 'opacity .25s',
      })
      document.body.appendChild(bar)
    }
    bar.style.opacity = t ? '1' : '0'
    if (t) bar.textContent = t
  }, text)
  // 1.3x: enough time to read each caption and to talk over it.
  if (ms) await wait(Math.round(ms * 1.3))
}

/** Full-screen title card for the opening and closing. */
async function titleCard(title, lines, ms) {
  await page.evaluate(
    ([t, l]) => {
      const card = document.createElement('div')
      card.id = 'walkthrough-card'
      card.innerHTML = `<div style="font:700 46px 'Segoe UI',system-ui">${t}</div>${l
        .map((x) => `<div style="font:400 23px/1.6 'Segoe UI',system-ui;opacity:.85;margin-top:10px">${x}</div>`)
        .join('')}`
      Object.assign(card.style, {
        position: 'fixed', inset: '0', zIndex: 2147483647, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '60px',
        background: 'linear-gradient(135deg,#0c1622,#1f3a63)', color: '#fff',
      })
      document.body.appendChild(card)
    },
    [title, lines],
  )
  await wait(ms)
  await page.evaluate(() => document.getElementById('walkthrough-card')?.remove())
}

async function typeSlow(text) {
  await page.keyboard.type(text, { delay: 45 })
}

async function signInAs(name) {
  await page.getByRole('button', { name: new RegExp(name) }).click()
  await page.getByRole('heading', { name: 'Documents', level: 1 }).waitFor()
}

const docList = () => page.getByRole('list', { name: 'Documents' })

// --- 1. Intro ----------------------------------------------------------------
await page.goto(BASE)
await page.getByRole('heading', { name: 'Sign in' }).waitFor()
await titleCard(
  'Ajaia Docs',
  ['A lightweight collaborative document editor', 'Live on Vercel · FastAPI + React · PostgreSQL (Neon)'],
  5000,
)
await caption('Anyone can create an account. Passwords are checked for strength as you type.', 1200)
await page.getByRole('button', { name: 'Create an account' }).click()
await page.getByLabel('Full name').fill('Sam Reviewer')
await page.getByLabel('Password', { exact: true }).click()
await typeSlow('password123')
await wait(1800)
await page.getByLabel('Password', { exact: true }).fill('')
await typeSlow('Quiet-harbour-42')
await wait(1800)
await caption('The page also has five colour themes and a dark mode.', 800)
for (const name of ['Violet', 'Forest', 'Ocean']) {
  await page.getByRole('radio', { name }).click()
  await wait(900)
}
await page.getByRole('button', { name: 'Sign in instead' }).click()
await caption('Three demo accounts are ready, so sharing can be tested without signing up. Let’s start as Alice.')
await signInAs('Alice Khan')

// --- 2. Documents page --------------------------------------------------------
await caption('The home page: templates to start from, starred documents, and every document Alice can open.', 5000)
await caption('Owned documents and documents shared with you are marked, and can be filtered separately.', 3000)
await page.getByRole('radio', { name: 'Owned by me' }).click()
await wait(1200)
await page.getByRole('radio', { name: 'Shared with me' }).click()
await wait(1200)
await page.getByRole('radio', { name: 'All' }).click()
await wait(800)

// --- 3. Create and edit -------------------------------------------------------
await caption('Create a document: New document opens the editor straight away.', 2500)
await page.getByRole('button', { name: 'New document' }).click()
await page.getByLabel('Document title').waitFor()
await caption('Rename it by clicking the title.', 1500)
await page.getByLabel('Document title').click()
await page.getByLabel('Document title').fill('')
await typeSlow('Q1 product plan')
await caption('Rich text from the toolbar or keyboard shortcuts: headings, bold, italic, underline, lists…', 1200)
const content = page.getByLabel('Document content')
await content.click()
await page.getByRole('button', { name: 'Heading 1' }).click()
await typeSlow('Q1 product plan')
await page.keyboard.press('Enter')
await typeSlow('Goals for the quarter are ')
await page.keyboard.press('Control+b')
await typeSlow('ambitious')
await page.keyboard.press('Control+b')
await typeSlow(' but ')
await page.keyboard.press('Control+i')
await typeSlow('realistic')
await page.keyboard.press('Control+i')
await typeSlow(', and ')
await page.keyboard.press('Control+u')
await typeSlow('measurable')
await page.keyboard.press('Control+u')
await typeSlow('.')
await page.keyboard.press('Enter')
await page.getByRole('button', { name: 'Heading 2' }).click()
await typeSlow('Milestones')
await page.keyboard.press('Enter')
await page.getByRole('button', { name: 'Bulleted list' }).click()
await typeSlow('Beta to first customers')
await page.keyboard.press('Enter')
await typeSlow('Public launch')
await page.keyboard.press('Enter')
await page.keyboard.press('Enter')
await caption('…plus checklists, highlighting, links and alignment.', 600)
await page.getByRole('button', { name: 'Checklist' }).click()
await typeSlow('Finish the pricing page')
await page.keyboard.press('Enter')
await typeSlow('Book the launch review')
await content.locator('ul[data-type="taskList"] input[type="checkbox"]').first().check()
await page.keyboard.press('Control+End')
await page.keyboard.press('Enter')
await page.keyboard.press('Enter')
await page.getByRole('button', { name: 'Highlight' }).click()
await typeSlow('Decision needed by Friday')
await page.getByRole('button', { name: 'Highlight' }).click()
await wait(600)
await caption('Every change autosaves within about a second. The status at the top says “All changes saved”.', 4500)

await caption('Reloading the page proves it is stored in the database, formatting included.', 2500)
await page.reload()
await content.locator('h1').waitFor()
await caption('Reloaded: title, headings, emphasis, lists and checklist all came back from PostgreSQL.', 4000)

// --- 4. Share ----------------------------------------------------------------
await caption('Sharing: only the owner sees the Share button.', 2000)
await page.getByRole('button', { name: 'Share', exact: true }).click()
const dialog = page.getByRole('dialog')
await dialog.getByPlaceholder('Add people by email').click()
await typeSlow('carol@ajaia.test')
await caption('Carol gets view-only access…', 1200)
await dialog.getByRole('button', { name: 'Share', exact: true }).click()
await dialog.getByText('carol@ajaia.test').waitFor()
await dialog.getByPlaceholder('Add people by email').click()
await typeSlow('bob@ajaia.test')
await dialog.getByLabel('Access for new people').selectOption({ label: 'Can edit' })
await caption('…and Bob can edit. Roles can be changed or removed here at any time.', 1200)
await dialog.getByRole('button', { name: 'Share', exact: true }).click()
await dialog.getByText('bob@ajaia.test').waitFor()
await wait(2500)
await dialog.getByRole('button', { name: 'Close' }).click()

// --- 5. Version history -------------------------------------------------------
await caption('Version history: earlier versions can be previewed and restored.', 2200)
await page.getByRole('button', { name: 'Version history' }).click()
await page.getByRole('dialog', { name: 'Version history' }).getByRole('list', { name: 'Versions' }).waitFor()
await caption('Autosaves are grouped per person, so the history stays readable. Restoring is recorded too.', 4500)
await page.keyboard.press('Escape')

// --- 6. Import ---------------------------------------------------------------
await caption('File upload: .txt, .md and .docx files become new, editable documents.', 2500)
await page.getByRole('link', { name: 'Back to documents' }).click()
await page.getByRole('heading', { name: 'Documents', level: 1 }).waitFor()
const chooser = page.waitForEvent('filechooser')
await page.getByRole('button', { name: 'Import file' }).click()
await (await chooser).setFiles(fixture)
await content.locator('h1').waitFor()
await caption('A Markdown file, imported: its heading, bold text and list are kept.', 4000)
await caption('Unsupported types such as PDF are rejected with a clear message.', 2500)
await page.getByRole('link', { name: 'Back to documents' }).click()
await page.locator('input[type=file]').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') })
await page.getByRole('alert').waitFor()
await wait(3000)

await caption('Stars pin important documents to the top, and search looks inside titles, owners and text.', 1500)
await page.getByRole('button', { name: 'Star Q1 product plan' }).click()
await page.getByRole('region', { name: 'Starred' }).waitFor()
await wait(2000)
await page.getByLabel('Search documents').click()
await typeSlow('milestones')
await wait(2500)
await page.getByLabel('Search documents').fill('')
await page.getByRole('button', { name: 'Star Q1 product plan' }).click()
await wait(1000)

await caption('Any document can be downloaded as Markdown, or printed and saved as PDF.', 1200)
await docList().getByRole('link', { name: /Q1 product plan/ }).click()
await content.locator('h1').waitFor()
await page.getByRole('button', { name: 'More actions' }).click()
await wait(2500)
const download = page.waitForEvent('download')
await page.getByRole('menuitem', { name: 'Download as Markdown' }).click()
await download
await wait(1500)
await page.getByRole('link', { name: 'Back to documents' }).click()
await page.getByRole('heading', { name: 'Documents', level: 1 }).waitFor()

// --- 7. Viewer and editor ----------------------------------------------------
await caption('Now sign in as Carol, who was given view-only access.', 2000)
await page.getByRole('button', { name: 'Sign out' }).click()
await signInAs('Carol Diaz')
await page.getByRole('radio', { name: 'Shared with me' }).click()
await caption('The shared document appears under “Shared with me”, marked View only, with its owner.', 4000)
await docList().getByRole('link', { name: /Q1 product plan/ }).click()
await content.locator('h1').waitFor()
await caption('Carol can read it but not change it: no toolbar, and the server rejects edits too.', 4500)
await caption('She can still make her own editable copy from the ⋯ menu.', 1500)
await page.getByRole('button', { name: 'More actions' }).click()
await wait(1200)
await page.getByRole('menuitem', { name: 'Make a copy' }).click()
await page.getByLabel('Document title').waitFor()
await caption('“Copy of Q1 product plan” now belongs to Carol, fully editable, and the original is untouched.', 4500)

await page.getByRole('button', { name: 'Sign out' }).click()
await signInAs('Bob Martin')
await caption('Bob has edit access, so he gets the full editor.', 2000)
await docList().getByRole('link', { name: /Q1 product plan/ }).click()
await content.locator('h1').waitFor()
await content.click()
await page.keyboard.press('Control+End')
await page.keyboard.press('Enter')
await typeSlow('Bob: added the launch budget.')
await caption('If two people save over each other, the later save is stopped with a clear warning instead of losing work.', 5000)

// --- 8. Settings --------------------------------------------------------------
await caption('Settings: profile name, password, editor font and page width, and the theme.', 2000)
await page.getByRole('link', { name: /account settings/ }).click()
await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor()
await wait(1500)
await page.mouse.wheel(0, 500)
await wait(1500)
await page.getByRole('radio', { name: 'Dark' }).check()
await caption('Dark mode, and every screen passes automated WCAG 2.2 AA accessibility checks in both themes.', 4500)
await page.getByRole('radio', { name: 'Light' }).check()
await page.getByRole('button', { name: 'Sign out' }).first().click()
await caption('', 300)

// --- 9. Close ---------------------------------------------------------------
await titleCard(
  'Under the hood',
  [
    'Owner / editor / viewer rules in one module · strangers get 404',
    'Optimistic version check stops lost updates · sanitised HTML storage',
    '48 API tests + 36 browser tests (incl. accessibility) · CI on every push',
    'Free hosting: Vercel + Neon, ~10 ms server time per request',
  ],
  9000,
)
await titleCard(
  'Deliberately left out',
  [
    'Real-time co-editing (needs CRDTs + websockets): conflicts are caught and explained instead',
    'Comments, images and attachments, PDF import, password reset by email',
    'Depth first: permissions, saving, history and accessibility done properly',
    'Next 2–4 hours: comments on selected text, live presence, then real-time editing',
  ],
  10000,
)
await titleCard(
  'How AI helped',
  [
    'Claude Code wrote most of the code; I decided scope, reviewed and tested everything',
    'Faster: boilerplate across files, unfamiliar libraries, turning rules into tests',
    'Caught and fixed: lost-update risk, a dark-mode bug, an email leak, slow live queries',
    'Verified with 48 API tests, 36 browser tests, accessibility scans and screenshots',
  ],
  10000,
)
await titleCard('Thank you', ['github.com/ab8uu/ajaia-docs', 'ajaia-docs-ten-jet.vercel.app'], 4000)

// Save the main page's recording by name (other short-lived pages, if any, are ignored).
const video = page.video()
await context.close()
await video.saveAs(path.join(out, 'walkthrough.webm'))
await browser.close()
console.log('Saved', path.join(out, 'walkthrough.webm'))

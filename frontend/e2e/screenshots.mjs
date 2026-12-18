// Captures the screenshots in /screenshots (fresh database recommended). Run with the app on port 8000:
//   node e2e/screenshots.mjs
import { chromium } from '@playwright/test'

const base = process.env.E2E_BASE_URL ?? 'http://localhost:8000'
const out = new URL('../../screenshots/', import.meta.url)
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL })

async function capture(theme, suffix = '') {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: 'reduce' })
  await context.addInitScript((t) => localStorage.setItem('ajaia-docs-theme', t), theme)
  const page = await context.newPage()
  const shot = (name) => page.screenshot({ path: decodeURIComponent(new URL(`${name}${suffix}.png`, out).pathname.slice(1)) })

  await page.goto(base)
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  await shot('1-sign-in')
  await page.getByRole('button', { name: /Alice Khan/ }).click()
  await page.getByRole('heading', { name: 'Documents', level: 1 }).waitFor()
  // Star the welcome document (once) so the Starred section shows.
  const starButton = page.getByRole('button', { name: 'Star Welcome to Ajaia Docs' })
  if ((await starButton.getAttribute('aria-pressed')) !== 'true') await starButton.click()
  await page.getByRole('region', { name: 'Starred' }).getByRole('link').waitFor()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(400)
  await shot('2-documents')
  await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
  await page.getByLabel('Document content').locator('h1').waitFor()
  await page.getByLabel('Document content').click()
  await shot('3-editor')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await page.getByRole('dialog').getByText('Carol Diaz').waitFor()
  await shot('4-share-dialog')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Version history' }).click()
  await page.getByRole('button', { name: /This is the current version|Restore this version/ }).waitFor()
  await shot('6-version-history')
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: /account settings/ }).click()
  await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor()
  await page.getByText('Documents you own').waitFor()
  await shot('7-settings')
  await page.getByRole('link', { name: 'All documents', exact: true }).click()
  await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
  await page.getByLabel('Document content').locator('h1').waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: /Carol Diaz/ }).click()
  await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
  await page.getByText('You have view-only access').waitFor()
  await shot('5-viewer-read-only')
  await context.close()
}

await capture('light')
await capture('dark', '-dark')
await browser.close()

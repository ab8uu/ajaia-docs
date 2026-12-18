// Captures the screenshots in /screenshots. Run with the app on port 8000:
//   node e2e/screenshots.mjs
import { chromium } from '@playwright/test'

const base = process.env.E2E_BASE_URL ?? 'http://localhost:8000'
const out = new URL('../../screenshots/', import.meta.url)
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const shot = (name) => page.screenshot({ path: new URL(name, out).pathname.slice(1) })

await page.goto(base)
await shot('1-login.png')
await page.getByRole('button', { name: /Alice Khan/ }).click()
await page.getByText('My documents').waitFor()
await shot('2-documents.png')
await page.getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
await page.getByLabel('Document content').locator('h1').waitFor()
await shot('3-editor.png')
await page.getByRole('button', { name: 'Share' }).click()
await page.getByRole('dialog').getByText('Carol Diaz').waitFor()
await shot('4-share-dialog.png')
await page.getByRole('button', { name: 'Close' }).click()
await page.getByRole('button', { name: 'Sign out' }).click()
await page.getByRole('button', { name: /Carol Diaz/ }).click()
await page.getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
await page.getByText('You have view-only access').waitFor()
await shot('5-viewer-read-only.png')
await browser.close()

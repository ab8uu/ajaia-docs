import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

async function signInAs(page: Page, name: string) {
  await page.goto('/')
  await page.getByRole('button', { name: new RegExp(name) }).click()
  await expect(page.getByText(`Signed in as`)).toBeVisible()
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
}

test('create, format, save, share and view as another user', async ({ page }) => {
  const title = `Q3 plan ${Date.now()}`

  // Alice creates and formats a document.
  await signInAs(page, 'Alice Khan')
  await page.getByRole('button', { name: '+ New document' }).click()
  const titleInput = page.getByLabel('Document title')
  await titleInput.fill(title)

  const editor = page.getByLabel('Document content')
  await editor.click()
  await page.getByRole('button', { name: 'Heading 1' }).click()
  await page.keyboard.type('Goals')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Bold (Ctrl+B)' }).click()
  await page.keyboard.type('Ship the editor')
  await expect(page.getByRole('status')).toHaveText('All changes saved')

  // Formatting survives a reload.
  await page.reload()
  await expect(page.getByLabel('Document content').locator('h1')).toHaveText('Goals')
  // Opening a document must not count as an edit (no spurious save or version bump).
  await expect(page.getByRole('status')).toHaveText('All changes saved')
  await expect(page.getByLabel('Document content').locator('strong')).toHaveText('Ship the editor')

  // Share with Carol as a viewer.
  await page.getByRole('button', { name: 'Share' }).click()
  await page.getByPlaceholder('Email address').fill('carol@ajaia.test')
  await page.getByRole('dialog').getByRole('button', { name: 'Share' }).click()
  await expect(page.getByRole('dialog').getByText('Carol Diaz')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await signOut(page)

  // Carol sees it under "Shared with me" and cannot edit.
  await signInAs(page, 'Carol Diaz')
  const sharedRow = page.getByRole('link', { name: new RegExp(title) })
  await expect(sharedRow).toContainText('View only')
  await sharedRow.click()
  await expect(page.getByText('You have view-only access')).toBeVisible()
  await expect(page.getByRole('toolbar', { name: 'Formatting' })).toHaveCount(0)
  await expect(page.getByLabel('Document content')).toHaveAttribute('contenteditable', 'false')
})

test('import a Markdown file as a new document', async ({ page }) => {
  await signInAs(page, 'Bob Martin')
  await page.locator('input[type=file]').setInputFiles(path.join(here, 'fixtures', 'launch-checklist.md'))
  await expect(page.getByLabel('Document title')).toHaveValue('launch-checklist')
  const content = page.getByLabel('Document content')
  await expect(content.locator('h1')).toHaveText('Launch checklist')
  await expect(content.locator('li')).toHaveCount(2)
})

test('unsupported file types are rejected with a clear message', async ({ page }) => {
  await signInAs(page, 'Bob Martin')
  await page.locator('input[type=file]').setInputFiles({
    name: 'scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  })
  await expect(page.getByRole('alert')).toContainText('Allowed: .txt, .md, .docx')
})

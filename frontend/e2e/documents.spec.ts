import { expect, test } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { createDocument, signInAs, unique } from './helpers'

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures')

test.describe('documents page', () => {
  test.beforeEach(async ({ page }) => signInAs(page, 'Bob Martin'))

  test('import a Markdown file with the file picker', async ({ page }) => {
    await page.locator('input[type=file]').setInputFiles(path.join(fixtures, 'launch-checklist.md'))
    await expect(page.getByLabel('Document title')).toHaveValue('launch-checklist')
    const content = page.getByLabel('Document content')
    await expect(content.locator('h1')).toHaveText('Launch checklist')
    await expect(content.locator('strong')).toHaveText('Alice')
    await expect(content.locator('li')).toHaveCount(2)
  })

  test('import a text file by drag and drop', async ({ page }) => {
    const bytes = [...readFileSync(path.join(fixtures, 'notes.txt'))]
    const dataTransfer = await page.evaluateHandle((data) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(data)], 'notes.txt', { type: 'text/plain' }))
      return transfer
    }, bytes)
    await page.locator('main').dispatchEvent('dragover', { dataTransfer })
    await expect(page.getByText('Drop to import as a new document')).toBeVisible()
    await page.locator('main').dispatchEvent('drop', { dataTransfer })
    await expect(page.getByLabel('Document title')).toHaveValue('notes')
    await expect(page.getByLabel('Document content')).toContainText('Agenda for Monday.')
  })

  test('unsupported and oversized files are rejected before upload', async ({ page }) => {
    await page.locator('input[type=file]').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') })
    await expect(page.getByRole('alert')).toContainText('"scan.pdf" is not supported. Allowed: .txt, .md, .docx.')
    await page.locator('input[type=file]').setInputFiles({
      name: 'huge.txt',
      mimeType: 'text/plain',
      buffer: Buffer.alloc(2 * 1024 * 1024 + 1, 'a'),
    })
    await expect(page.getByRole('alert')).toContainText('"huge.txt" is larger than 2 MB.')
  })

  test('search and filters narrow the list', async ({ page }) => {
    const title = unique('Findable zebra')
    await createDocument(page, title)
    await page.getByRole('link', { name: 'Back to documents' }).click()

    await page.getByLabel('Search documents').fill('zebra')
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ })).toHaveCount(0)

    await page.getByLabel('Search documents').fill('no-such-document-xyz')
    await expect(page.getByText('No documents match "no-such-document-xyz"')).toBeVisible()
    await page.getByLabel('Search documents').fill('')

    await page.getByRole('radio', { name: 'Shared with me' }).click()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ })).toContainText('Can edit')
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })).toHaveCount(0)
    await page.getByRole('radio', { name: 'Owned by me' }).click()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ })).toHaveCount(0)
  })
})

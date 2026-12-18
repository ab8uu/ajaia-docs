import { expect, test } from '@playwright/test'
import { createDocument, saveStatus, signInAs, typeInEditor, unique } from './helpers'

test.describe('document editing', () => {
  test.beforeEach(async ({ page }) => signInAs(page, 'Alice Khan'))

  test('formatting is applied, autosaved and preserved after reload', async ({ page }) => {
    await createDocument(page, unique('Formatting'))
    const content = page.getByLabel('Document content')
    await content.click()

    await page.getByRole('button', { name: 'Heading 1' }).click()
    await page.keyboard.type('Quarterly goals')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Heading 2' }).click()
    await page.keyboard.type('Product')
    await page.keyboard.press('Enter')
    for (const [button, text] of [
      ['Bold (Ctrl+B)', 'bold'],
      ['Italic (Ctrl+I)', 'italic'],
      ['Underline (Ctrl+U)', 'underlined'],
    ] as const) {
      await page.getByRole('button', { name: button }).click()
      await page.keyboard.type(text)
      await page.getByRole('button', { name: button }).click()
      await page.keyboard.type(' ')
    }
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Bulleted list' }).click()
    await page.keyboard.type('First bullet')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Second bullet')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter') // leave the list
    await page.getByRole('button', { name: 'Numbered list' }).click()
    await page.keyboard.type('Step one')

    await expect(page.getByRole('button', { name: 'Numbered list' })).toHaveAttribute('aria-pressed', 'true')
    await expect(saveStatus(page)).toHaveText('All changes saved')

    await page.reload()
    const reopened = page.getByLabel('Document content')
    await expect(reopened.locator('h1')).toHaveText('Quarterly goals')
    await expect(reopened.locator('h2')).toHaveText('Product')
    await expect(reopened.locator('strong')).toHaveText('bold')
    await expect(reopened.locator('em')).toHaveText('italic')
    await expect(reopened.locator('u')).toHaveText('underlined')
    await expect(reopened.locator('ul > li')).toHaveCount(2)
    await expect(reopened.locator('ol > li')).toHaveText('Step one')
    // Opening a document must not count as an edit.
    await expect(saveStatus(page)).toHaveText('All changes saved')
  })

  test('renaming shows in the list straight away, and reopening shows the latest content', async ({ page }) => {
    const title = unique('Rename me')
    await createDocument(page, title)
    await typeInEditor(page, 'First version')
    await expect(saveStatus(page)).toHaveText('All changes saved')

    await page.getByRole('link', { name: 'Back to documents' }).click()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })).toBeVisible()

    // Reopen, edit again, leave, reopen: the newest text must load and saving must not conflict.
    await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) }).click()
    await expect(page.getByLabel('Document content')).toContainText('First version')
    await typeInEditor(page, ' and second')
    await expect(saveStatus(page)).toHaveText('All changes saved')
    await page.getByRole('link', { name: 'Back to documents' }).click()
    await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) }).click()
    await expect(page.getByLabel('Document content')).toContainText('First version and second')
    await typeInEditor(page, '!')
    await expect(saveStatus(page)).toHaveText('All changes saved')
  })

  test('Ctrl+S saves immediately and word count updates', async ({ page }) => {
    await createDocument(page, unique('Shortcut'))
    await typeInEditor(page, 'one two three')
    await page.keyboard.press('ControlOrMeta+s')
    await expect(saveStatus(page)).toHaveText('All changes saved')
    await expect(page.getByText(/3 words · 13 characters/)).toBeVisible()
  })

  test('empty title is rejected and restored', async ({ page }) => {
    const title = unique('Keep my name')
    await createDocument(page, title)
    await page.getByLabel('Document title').fill('')
    await page.getByLabel('Document content').click()
    await expect(page.getByLabel('Document title')).toHaveValue(title)
    await page.reload()
    await expect(page.getByLabel('Document title')).toHaveValue(title) // the empty title was never saved
  })

  test('make a copy, download as Markdown, and delete with confirmation', async ({ page }) => {
    const title = unique('Original')
    await createDocument(page, title)
    await typeInEditor(page, 'Copy this text')
    await expect(saveStatus(page)).toHaveText('All changes saved')

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Download as Markdown' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe(`${title}.md`)

    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Make a copy' }).click()
    await expect(page.getByLabel('Document title')).toHaveValue(`Copy of ${title}`)
    await expect(page.getByLabel('Document content')).toContainText('Copy this text')
    await expect(saveStatus(page)).toHaveText('All changes saved') // fresh editor state, not the original's

    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    const confirm = page.getByRole('dialog', { name: 'Delete this document?' })
    await confirm.getByRole('button', { name: 'Cancel' }).click()
    await expect(confirm).toBeHidden()
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    await confirm.getByRole('button', { name: 'Delete document' }).click()
    await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(`Copy of ${title}`) })).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })).toHaveCount(1)
  })

  test('keyboard: toolbar arrow keys, menu, and the shortcuts dialog', async ({ page }) => {
    await createDocument(page, unique('Keyboard'))
    const toolbar = page.getByRole('toolbar', { name: 'Formatting' })
    await toolbar.getByRole('button').first().focus()
    await page.keyboard.press('End')
    await expect(toolbar.getByRole('button', { name: 'Align right' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(toolbar.getByRole('button').first()).toBeFocused()

    await page.getByRole('button', { name: 'More actions' }).focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitem', { name: 'Make a copy' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByRole('menuitem', { name: 'Download as Markdown' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(page.getByRole('button', { name: 'More actions' })).toBeFocused()

    await page.keyboard.press('?')
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeHidden()
  })

  test('unknown document shows a friendly message', async ({ page }) => {
    await page.goto('/documents/999999')
    await expect(page.getByRole('heading', { name: 'Document unavailable' })).toBeVisible()
    await expect(page.getByText('Document not found.')).toBeVisible()
  })
})

import { expect, test } from '@playwright/test'
import { createDocument, saveStatus, signInAs, typeInEditor, unique } from './helpers'

test.describe('productivity features', () => {
  test.beforeEach(async ({ page }) => signInAs(page, 'Alice Khan'))

  test('a template creates a ready-made document', async ({ page }) => {
    await page.getByRole('button', { name: /^Meeting notes Agenda/ }).click()
    await expect(page.getByLabel('Document title')).toHaveValue(/^Meeting notes – /)
    const content = page.getByLabel('Document content')
    await expect(content.locator('h1')).toHaveText('Meeting notes')
    await expect(content.locator('h2')).toHaveText(['Agenda', 'Notes', 'Action items'])
    await expect(content.locator('ul[data-type="taskList"] input[type="checkbox"]')).toHaveCount(1)
    await expect(saveStatus(page)).toHaveText('All changes saved')
  })

  test('checklist, highlight, link and alignment are saved and survive a reload', async ({ page }) => {
    await createDocument(page, unique('Rich'))
    const content = page.getByLabel('Document content')
    await content.click()

    await page.getByRole('button', { name: 'Checklist' }).click()
    await page.keyboard.type('Ship it')
    await content.locator('ul[data-type="taskList"] input[type="checkbox"]').check()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter') // leave the checklist

    await page.getByRole('button', { name: 'Highlight' }).click()
    await page.keyboard.type('Important')
    await page.getByRole('button', { name: 'Highlight' }).click()
    await page.keyboard.press('Enter')

    await page.getByRole('button', { name: 'Align centre' }).click()
    await page.keyboard.type('Centred line')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Align left' }).click()

    // Links: invalid input is explained, a bare domain gets https:// added.
    await page.keyboard.type('Ajaia site')
    await page.keyboard.press('Shift+Home')
    await page.getByRole('button', { name: 'Link (Ctrl+K)' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add link' })
    await dialog.getByLabel('Web address').fill('javascript:alert(1)')
    await dialog.getByRole('button', { name: 'Save link' }).click()
    await expect(dialog.getByText(/Enter a web address/)).toBeVisible()
    await dialog.getByLabel('Web address').fill('ajaia.ai')
    await dialog.getByRole('button', { name: 'Save link' }).click()
    await expect(dialog).toBeHidden()

    await expect(saveStatus(page)).toHaveText('All changes saved')
    await page.reload()
    const reopened = page.getByLabel('Document content')
    await expect(reopened.locator('li[data-checked="true"]')).toContainText('Ship it')
    await expect(reopened.locator('mark')).toHaveText('Important')
    await expect(reopened.locator('p[style*="center"]')).toHaveText('Centred line')
    await expect(reopened.locator('a')).toHaveAttribute('href', 'https://ajaia.ai/')
    await expect(reopened.locator('a')).toHaveText('Ajaia site')
  })

  test('version history shows earlier versions and restores one', async ({ page }) => {
    await createDocument(page, unique('History'))
    await typeInEditor(page, 'First draft')
    await expect(saveStatus(page)).toHaveText('All changes saved')

    await page.getByRole('button', { name: 'Version history' }).click()
    const history = page.getByRole('dialog', { name: 'Version history' })
    const versions = history.getByRole('list', { name: 'Versions' }).getByRole('button')
    await expect(versions).toHaveCount(2) // created + the edits, grouped
    await expect(versions.first()).toContainText('Current')
    await expect(history.getByRole('button', { name: 'This is the current version' })).toBeDisabled()

    // Pick the empty "Created" version and restore it.
    await versions.last().click()
    await expect(versions.last()).toHaveAttribute('aria-current', 'true')
    await expect(history.getByRole('article')).not.toContainText('First draft')
    await history.getByRole('button', { name: 'Restore this version' }).click()
    await expect(history).toBeHidden()
    await expect(page.getByText('Version restored')).toBeVisible()
    await expect(page.getByLabel('Document content')).not.toContainText('First draft')

    // Editing after a restore saves normally (no false conflict), and the restore is in the history.
    await typeInEditor(page, 'After restore')
    await expect(saveStatus(page)).toHaveText('All changes saved')
    await page.getByRole('button', { name: 'Version history' }).click()
    await expect(versions).toHaveCount(4)
    await expect(versions.nth(1)).toContainText('Restored an earlier version')
  })

  test('viewers do not get version history', async ({ page }) => {
    await page.getByRole('button', { name: 'Sign out' }).click()
    await signInAs(page, 'Carol Diaz')
    await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
    await expect(page.getByText('You have view-only access')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Version history' })).toHaveCount(0)
  })

  test('starring pins a document and the Starred filter shows it', async ({ page }) => {
    const title = unique('Starry')
    await createDocument(page, title)
    await page.getByRole('button', { name: 'Star', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Star', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('link', { name: 'Back to documents' }).click()

    const starred = page.getByRole('region', { name: 'Starred' })
    await expect(starred.getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await page.getByRole('radio', { name: 'Starred' }).click()
    const list = page.getByRole('list', { name: 'Documents' })
    await expect(list.getByRole('link', { name: new RegExp(title) })).toBeVisible()

    // Unstar from the list; it leaves the Starred view and stays unstarred after a reload.
    await page.getByRole('button', { name: `Star ${title}` }).click()
    await expect(list.getByRole('link', { name: new RegExp(title) })).toHaveCount(0)
    await page.reload()
    await expect(page.getByRole('button', { name: `Star ${title}` })).toHaveAttribute('aria-pressed', 'false')
  })

  test('the list shows a preview, and search finds text inside documents', async ({ page }) => {
    const title = unique('Preview')
    const word = `pineapple${Date.now().toString(36)}`
    await createDocument(page, title)
    await typeInEditor(page, `Quarterly ${word} forecast`)
    await expect(saveStatus(page)).toHaveText('All changes saved')
    await page.getByRole('link', { name: 'Back to documents' }).click()
    const row = page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })
    await expect(row).toContainText(`Quarterly ${word} forecast`)
    await page.getByLabel('Search documents').fill(word)
    await expect(row).toBeVisible()
    await expect(page.getByRole('list', { name: 'Documents' }).getByRole('link')).toHaveCount(1)
  })

  test('outline lists headings and jumps to them', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 800 })
    await createDocument(page, unique('Outline'))
    const content = page.getByLabel('Document content')
    await content.click()
    await page.getByRole('button', { name: 'Heading 1' }).click()
    await page.keyboard.type('Introduction')
    await page.keyboard.press('Enter')
    for (let i = 0; i < 40; i++) await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Heading 2' }).click()
    await page.keyboard.type('Details far below')
    await page.keyboard.press('ControlOrMeta+Home')

    const outline = page.getByRole('navigation', { name: 'Outline' })
    await expect(outline.getByRole('button')).toHaveText(['Introduction', 'Details far below'])
    await outline.getByRole('button', { name: 'Details far below' }).click()
    await expect(content.locator('h2')).toBeInViewport()
  })

  test('print or save as PDF is offered', async ({ page }) => {
    await createDocument(page, unique('Print'))
    await page.evaluate(() => {
      ;(window as unknown as { printed: boolean }).printed = false
      window.print = () => {
        ;(window as unknown as { printed: boolean }).printed = true
      }
    })
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('menuitem', { name: 'Print or save as PDF' }).click()
    expect(await page.evaluate(() => (window as unknown as { printed: boolean }).printed)).toBe(true)
  })
})

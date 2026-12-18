import { expect, test } from '@playwright/test'
import { createDocument, newSession, saveStatus, shareWith, signInAs, typeInEditor, unique } from './helpers'

test('viewer sees the document read-only and can make an editable copy', async ({ page }) => {
  const title = unique('Shared plan')
  await signInAs(page, 'Alice Khan')
  await createDocument(page, title)
  await typeInEditor(page, 'Read me')
  await expect(saveStatus(page)).toHaveText('All changes saved')
  await shareWith(page, 'carol@ajaia.test', 'Can view')

  await page.getByRole('button', { name: 'Sign out' }).click()
  await signInAs(page, 'Carol Diaz')
  await page.getByRole('radio', { name: 'Shared with me' }).click()
  const row = page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) })
  await expect(row).toContainText('View only')
  await expect(row).toContainText('Alice Khan')
  await row.click()

  await expect(page.getByText('You have view-only access')).toBeVisible()
  await expect(page.getByRole('toolbar', { name: 'Formatting' })).toHaveCount(0)
  await expect(page.getByLabel('Document content')).toHaveAttribute('contenteditable', 'false')
  await expect(page.getByLabel('Document title')).toHaveAttribute('readonly', '')
  await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'More actions' }).click()
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0)

  await page.getByRole('menuitem', { name: 'Make a copy' }).click()
  await expect(page.getByLabel('Document title')).toHaveValue(`Copy of ${title}`)
  await expect(page.getByLabel('Document content')).toHaveAttribute('contenteditable', 'true')
  await expect(page.getByText('You own this document')).toBeVisible()
})

test('editor changes are visible to the owner; roles can be changed and access removed', async ({ page, browser }) => {
  const title = unique('Team doc')
  await signInAs(page, 'Alice Khan')
  const id = await createDocument(page, title)
  await shareWith(page, 'bob@ajaia.test', 'Can edit')

  const bob = await newSession(browser, 'Bob Martin')
  await bob.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) }).click()
  await expect(bob.getByRole('toolbar', { name: 'Formatting' })).toBeVisible()
  await typeInEditor(bob, 'Edited by Bob')
  await expect(saveStatus(bob)).toHaveText('All changes saved')

  await page.reload()
  await expect(page.getByLabel('Document content')).toContainText('Edited by Bob')

  // Downgrade Bob to viewer, then remove him.
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Access for Bob Martin').selectOption({ label: 'Can view' })
  await expect(page.getByText('Bob Martin can view this document')).toBeVisible()
  await bob.reload()
  await expect(bob.getByText('You have view-only access')).toBeVisible()

  await dialog.getByRole('button', { name: 'Remove Bob Martin' }).click()
  await expect(dialog.getByText('bob@ajaia.test')).toHaveCount(0)
  await bob.goto(`/documents/${id}`)
  await expect(bob.getByRole('heading', { name: 'Document unavailable' })).toBeVisible()
  await bob.context().close()
})

test('sharing with an unknown email shows a clear error', async ({ page }) => {
  await signInAs(page, 'Alice Khan')
  await createDocument(page, unique('Lonely'))
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('Add people by email').fill('nobody@ajaia.test')
  await dialog.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('No user with email nobody@ajaia.test')
})

test('simultaneous edits: the stale save is stopped with a clear warning', async ({ page, browser }) => {
  const title = unique('Race')
  await signInAs(page, 'Alice Khan')
  const id = await createDocument(page, title)
  await shareWith(page, 'bob@ajaia.test', 'Can edit')

  const bob = await newSession(browser, 'Bob Martin')
  await bob.goto(`/documents/${id}`)
  await expect(bob.getByLabel('Document content')).toBeVisible()

  await typeInEditor(page, 'Alice wins')
  await expect(saveStatus(page)).toHaveText('All changes saved')
  await typeInEditor(bob, 'Bob is late')
  await expect(bob.getByRole('alert')).toContainText('Someone else saved a newer version')
  await expect(saveStatus(bob)).toHaveText('Edited elsewhere')

  await bob.getByRole('button', { name: 'Load latest' }).click()
  await expect(bob.getByLabel('Document content')).toContainText('Alice wins')
  await bob.context().close()
})

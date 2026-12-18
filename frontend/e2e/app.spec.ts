import { expect, test } from '@playwright/test'
import { createDocument, expectAccessible, signInAs, unique } from './helpers'

test('wrong password shows an error; the session survives a reload; sign out works', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Email').fill('alice@ajaia.test')
  await page.getByLabel('Password', { exact: true }).fill('wrong-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password.')

  await page.getByLabel('Password', { exact: true }).fill('demo1234')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
  await expect(page).toHaveTitle('Documents · Ajaia Docs')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('dark mode can be toggled and is remembered', async ({ page }) => {
  await signInAs(page, 'Alice Khan')
  const html = page.locator('html')
  const before = await html.getAttribute('data-theme')
  await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click()
  const after = await html.getAttribute('data-theme')
  expect(after).not.toBe(before)
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', after!)
})

test('focus starts at the page heading, and the skip link jumps past the header', async ({ page }) => {
  await signInAs(page, 'Alice Khan')
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeFocused()

  await page.reload()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to main content' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#main$/)
})

test.describe('accessibility (WCAG 2.2 A and AA, axe-core)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`every screen passes in ${theme} mode`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('ajaia-docs-theme', t), theme)
      // Measure the settled UI, not a fade-in frame (the app honours reduced motion).
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
      await expectAccessible(page, 'sign-in page')

      await signInAs(page, 'Alice Khan')
      await expectAccessible(page, 'documents page')

      // A document with headings, bold, italic, underline and a list: checks text contrast too.
      await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
      await expect(page.getByLabel('Document content').locator('h1')).toBeVisible()
      await expectAccessible(page, 'document with content')

      await page.getByRole('link', { name: 'Back to documents' }).click()
      await createDocument(page, unique('A11y'))
      await expectAccessible(page, 'new empty document')

      await page.getByRole('button', { name: 'Share', exact: true }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
      await expectAccessible(page, 'share dialog')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: 'More actions' }).click()
      await expectAccessible(page, 'actions menu')
    })
  }
})

test('pages load quickly and the editor code is only loaded when needed', async ({ page }) => {
  const scripts: string[] = []
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()))

  const started = Date.now()
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  expect(Date.now() - started).toBeLessThan(3000)
  expect(scripts.some((s) => s.includes('EditorPage'))).toBe(false)

  await signInAs(page, 'Alice Khan')
  const opened = Date.now()
  await page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: /Welcome to Ajaia Docs/ }).click()
  await expect(page.getByLabel('Document content').locator('h1')).toBeVisible()
  expect(Date.now() - opened).toBeLessThan(3000)
  expect(scripts.some((s) => s.includes('EditorPage'))).toBe(true)
})

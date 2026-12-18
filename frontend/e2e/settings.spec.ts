import { expect, test, type Page } from '@playwright/test'
import { createDocument, expectAccessible, signInAs, unique } from './helpers'

async function createAccount(page: Page, name: string, email: string, password: string) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible()
  await page.getByLabel('Full name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
}

const openSettings = (page: Page) => page.getByRole('link', { name: /account settings/ }).click()

test('create an account, rename it, and change its password', async ({ page }) => {
  const email = `${unique('dana').replace(' ', '.')}@example.com`
  await createAccount(page, 'Dana Lee', email, 'first password')
  await expect(page.getByText('No documents yet')).toBeVisible()

  // Signing up twice with the same email is refused clearly.
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Full name').fill('Someone')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('another password')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('already exists')
  await page.getByRole('button', { name: 'Sign in instead' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('first password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()

  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
  await expect(page).toHaveTitle('Settings · Ajaia Docs')

  // Profile name: saved and shown in the header.
  await page.getByLabel('Display name').fill('Dana Lee-Smith')
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect(page.getByText('Name updated')).toBeVisible()
  await expect(page.getByRole('banner')).toContainText('Dana Lee-Smith')
  await expect(page.getByRole('button', { name: 'Save name' })).toBeDisabled()

  // Password: checks in the browser, then on the server, then success.
  const security = page.getByRole('region', { name: 'Password' })
  await security.getByLabel('Current password').fill('first password')
  await security.getByLabel('New password', { exact: true }).fill('short')
  await security.getByLabel('Confirm new password').fill('different')
  await security.getByRole('button', { name: 'Change password' }).click()
  await expect(security.getByLabel('New password', { exact: true })).toHaveAccessibleDescription(
    /at least 8 characters/,
  )
  await expect(security.getByText('The two new passwords do not match.')).toBeVisible()

  await security.getByLabel('Current password').fill('wrong password')
  await security.getByLabel('New password', { exact: true }).fill('second password')
  await security.getByLabel('Confirm new password').fill('second password')
  await security.getByRole('button', { name: 'Change password' }).click()
  await expect(security.getByRole('alert')).toContainText('Your current password is incorrect.')

  await security.getByLabel('Current password').fill('first password')
  await security.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Password changed')).toBeVisible()
  await expect(security.getByLabel('Current password')).toHaveValue('')

  // The old password no longer works; the new one does.
  await page.getByRole('button', { name: 'Sign out' }).first().click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('first password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Incorrect email or password.')
  await page.getByLabel('Password', { exact: true }).fill('second password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
})

test('a new account can be shared with', async ({ page, browser }) => {
  const email = `${unique('erin').replace(' ', '.')}@example.com`
  await createAccount(page, 'Erin Park', email, 'maple window 9')

  const alice = await browser.newPage()
  await signInAs(alice, 'Alice Khan')
  const title = unique('For Erin')
  await createDocument(alice, title)
  await alice.getByRole('button', { name: 'Share', exact: true }).click()
  await alice.getByPlaceholder('Add people by email').fill(email)
  await alice.getByRole('dialog').getByRole('button', { name: 'Share', exact: true }).click()
  await expect(alice.getByRole('dialog').getByText(email)).toBeVisible()
  await alice.close()

  await page.reload()
  await page.getByRole('radio', { name: 'Shared with me' }).click()
  await expect(
    page.getByRole('list', { name: 'Documents' }).getByRole('link', { name: new RegExp(title) }),
  ).toBeVisible()
})

test('demo accounts explain why their password cannot change', async ({ page }) => {
  await signInAs(page, 'Bob Martin')
  await openSettings(page)
  const security = page.getByRole('region', { name: 'Password' })
  await expect(security.getByText(/shared demo account/)).toBeVisible()
  await expect(security.getByLabel('Current password')).toHaveCount(0)
})

test('editor preferences follow the account and apply to documents', async ({ page }) => {
  const email = `${unique('fay').replace(' ', '.')}@example.com`
  await createAccount(page, 'Fay Wong', email, 'harbour lights 7')
  await openSettings(page)

  const editorPrefs = page.getByRole('region', { name: 'Editor' })
  await editorPrefs.getByRole('radio', { name: /Serif/ }).check()
  await expect(editorPrefs.getByRole('status')).toHaveText('Preferences saved')
  await editorPrefs.getByRole('radio', { name: /Wide/ }).check()
  await expect(editorPrefs.getByRole('status')).toHaveText('Preferences saved')
  await editorPrefs.getByRole('checkbox', { name: /Check spelling/ }).uncheck()
  await expect(editorPrefs.getByRole('status')).toHaveText('Preferences saved')

  // Saved on the server: still set after signing in again.
  await page.getByRole('button', { name: 'Sign out' }).first().click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('harbour lights 7')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await openSettings(page)
  await expect(editorPrefs.getByRole('radio', { name: /Serif/ })).toBeChecked()
  await expect(editorPrefs.getByRole('radio', { name: /Wide/ })).toBeChecked()
  await expect(editorPrefs.getByRole('checkbox', { name: /Check spelling/ })).not.toBeChecked()

  // And applied in the editor.
  await page.getByRole('link', { name: 'All documents', exact: true }).click()
  await createDocument(page, unique('Prefs'))
  const content = page.getByLabel('Document content')
  await expect(content).toHaveClass(/font-serif/)
  await expect(content).toHaveAttribute('spellcheck', 'false')
  await expect(page.locator('article.doc-sheet').locator('..')).toHaveClass(/max-w-\[64rem\]/)
})

test('theme can be light, dark or follow the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await signInAs(page, 'Alice Khan')
  await openSettings(page)
  const appearance = page.getByRole('region', { name: 'Appearance' })
  const html = page.locator('html')

  await appearance.getByRole('radio', { name: 'Light' }).check()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await appearance.getByRole('radio', { name: /Match system/ }).check()
  await expect(html).toHaveAttribute('data-theme', 'dark') // the emulated system setting
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(html).toHaveAttribute('data-theme', 'light') // follows a live system change
  await page.reload()
  await expect(appearance.getByRole('radio', { name: /Match system/ })).toBeChecked()
})

test('settings and sign-up pass the accessibility scan in both themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.evaluate((t) => localStorage.setItem('ajaia-docs-theme', t), theme)
    await page.reload()
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expectAccessible(page, `create account (${theme})`)
    await page.getByRole('button', { name: 'Sign in instead' }).click()
    await signInAs(page, 'Alice Khan')
    await openSettings(page)
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
    await expectAccessible(page, `settings (${theme})`)
    await page.getByRole('button', { name: 'Sign out' }).first().click()
  }
})

test('sign-up explains weak passwords before creating the account', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Full name').fill('Gil Ortega')
  await page.getByLabel('Email').fill(`${unique('gil').replace(' ', '.')}@example.com`)
  const password = page.getByLabel('Password', { exact: true })
  await password.fill('password123')
  await expect(page.getByText('Password strength: Too weak.')).toBeVisible()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('too common')
  await password.fill('Gil-rocks-2027')
  await expect(page.getByText(/must not contain your name/)).toBeVisible()
  await password.fill('Quiet-harbour-42')
  await expect(page.getByText('Password strength: Strong.')).toBeVisible()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
})

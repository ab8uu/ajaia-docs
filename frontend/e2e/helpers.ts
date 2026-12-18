import AxeBuilder from '@axe-core/playwright'
import { expect, type Browser, type Page } from '@playwright/test'

export const unique = (prefix: string) => `${prefix} ${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`

export async function signInAs(page: Page, name: 'Alice Khan' | 'Bob Martin' | 'Carol Diaz') {
  await page.goto('/')
  await page.getByRole('button', { name: new RegExp(name) }).click()
  await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
}

/** A separate browser session, so two people can work at the same time. */
export async function newSession(browser: Browser, name: 'Alice Khan' | 'Bob Martin' | 'Carol Diaz') {
  const context = await browser.newContext()
  const page = await context.newPage()
  await signInAs(page, name)
  return page
}

export async function createDocument(page: Page, title: string) {
  await page.getByRole('button', { name: 'New document' }).click()
  await expect(page.getByLabel('Document title')).toHaveValue('Untitled document')
  await page.getByLabel('Document title').fill(title)
  await expect(page.getByRole('status').filter({ hasText: 'All changes saved' }).first()).toBeVisible()
  return Number(page.url().split('/').pop())
}

export function saveStatus(page: Page) {
  return page.getByRole('status').filter({ hasText: /saved|Saving|Unsaved|Not saved|Edited elsewhere/ }).first()
}

export async function typeInEditor(page: Page, text: string) {
  await page.getByLabel('Document content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(text)
}

export async function shareWith(page: Page, email: string, role: 'Can view' | 'Can edit') {
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('Add people by email').fill(email)
  await dialog.getByLabel('Access for new people').selectOption({ label: role })
  await dialog.getByRole('button', { name: 'Share', exact: true }).click()
  await expect(dialog.getByText(email)).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
}

/** Fails on any WCAG 2.0/2.1/2.2 level A or AA violation found by axe-core. */
export async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.html}`)
  expect(summary, `Accessibility violations on ${label}`).toEqual([])
}

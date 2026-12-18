import { useEffect, useRef, useState } from 'react'

/** WCAG 2.4.2: every view has a descriptive page title. */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Ajaia Docs` : 'Ajaia Docs'
  }, [title])
}

// True until the first page has rendered. On a fresh load the browser's own
// focus order applies (so the skip link comes first); after that, in-app
// navigation moves focus to the new page's heading.
let firstPage = true

/**
 * After in-app navigation, moves focus to the page heading so keyboard and
 * screen reader users start at the top of the new content (WCAG 2.4.3).
 */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (firstPage) {
      firstPage = false
      return
    }
    ref.current?.focus({ preventScroll: true })
  }, [])
  return ref
}

type Theme = 'light' | 'dark'
export type ThemeChoice = Theme | 'system'
const THEME_KEY = 'ajaia-docs-theme'
const THEME_EVENT = 'ajaia:theme'
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

function readChoice(): ThemeChoice {
  const saved = localStorage.getItem(THEME_KEY)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

function resolve(choice: ThemeChoice): Theme {
  if (choice !== 'system') return choice
  return darkQuery().matches ? 'dark' : 'light'
}

/**
 * Light, dark or "match the system". The choice is kept in this browser and
 * shared by every component using the hook (header toggle and settings page).
 */
export function useTheme() {
  const [choice, setChoiceState] = useState<ThemeChoice>(readChoice)
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches)
  const theme: Theme = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const media = darkQuery()
    const onSystem = () => setSystemDark(media.matches)
    const onChoice = () => setChoiceState(readChoice())
    media.addEventListener('change', onSystem)
    window.addEventListener(THEME_EVENT, onChoice)
    return () => {
      media.removeEventListener('change', onSystem)
      window.removeEventListener(THEME_EVENT, onChoice)
    }
  }, [])

  const setChoice = (next: ThemeChoice) => {
    if (next === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, next)
    window.dispatchEvent(new Event(THEME_EVENT))
  }
  const toggle = () => setChoice(resolve(choice) === 'dark' ? 'light' : 'dark')

  return { theme, choice, setChoice, toggle }
}

export const ACCENTS = [
  { value: 'blue', label: 'Ocean', swatch: '#1f5fbf' },
  { value: 'violet', label: 'Violet', swatch: '#6d3fc8' },
  { value: 'green', label: 'Forest', swatch: '#0b7a55' },
  { value: 'rose', label: 'Rose', swatch: '#b8336a' },
  { value: 'amber', label: 'Sunset', swatch: '#b04a0c' },
] as const
export type Accent = (typeof ACCENTS)[number]['value']
const ACCENT_KEY = 'ajaia-docs-accent'
const ACCENT_EVENT = 'ajaia:accent'

function readAccent(): Accent {
  const saved = localStorage.getItem(ACCENT_KEY)
  return ACCENTS.some((a) => a.value === saved) ? (saved as Accent) : 'blue'
}

/** Colour theme (accent colour), kept in this browser like light / dark. */
export function useAccent() {
  const [accent, setAccentState] = useState<Accent>(readAccent)
  useEffect(() => {
    document.documentElement.dataset.accent = accent
  }, [accent])
  useEffect(() => {
    const onChange = () => setAccentState(readAccent())
    window.addEventListener(ACCENT_EVENT, onChange)
    return () => window.removeEventListener(ACCENT_EVENT, onChange)
  }, [])
  const setAccent = (next: Accent) => {
    localStorage.setItem(ACCENT_KEY, next)
    window.dispatchEvent(new Event(ACCENT_EVENT))
  }
  return { accent, setAccent }
}

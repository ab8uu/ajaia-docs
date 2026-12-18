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
const THEME_KEY = 'ajaia-docs-theme'

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Light/dark theme: follows the system until the user chooses. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(THEME_KEY) as Theme | null) ?? systemTheme())
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const toggle = () =>
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      localStorage.setItem(THEME_KEY, next)
      return next
    })
  return [theme, toggle]
}

export type Theme = 'dark' | 'light'

export const STORAGE_KEY = 'accidents-theme'

export function getInitialTheme(): Theme {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === 'dark' ? 'dark' : 'light'
}

export interface AccessibilitySettings {
  /** How much larger everything is, except the map itself. */
  size: 1 | 1.15 | 1.3
  contrast: boolean
  /** No animations, whatever the system setting is. */
  still: boolean
}

export const defaults: AccessibilitySettings = { size: 1, contrast: false, still: false }

// index.html reads this too, so the page is right from its first moment.
const STORAGE_KEY = 'accidents-accessibility'

export function loadSettings(): AccessibilitySettings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }
  } catch {
    return defaults
  }
}

/** Saves the settings and puts them on the page. The styles are in theme.css. */
export function applySettings(settings: AccessibilitySettings) {
  const root = document.documentElement
  root.style.setProperty('--size', String(settings.size))
  root.toggleAttribute('data-contrast', settings.contrast)
  root.toggleAttribute('data-still', settings.still)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

/** Chosen here or in the system. */
export const wantsNoMotion = () =>
  document.documentElement.hasAttribute('data-still') || window.matchMedia('(prefers-reduced-motion: reduce)').matches

import { useEffect, useState } from 'react'
import { sendEvent } from '../../analytics'
import { getInitialTheme, STORAGE_KEY, type Theme } from './theme'
import { SunIcon } from './SunIcon'
import { MoonIcon } from './MoonIcon'

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    sendEvent('theme_change', { theme: next })
  }

  const ariaLabel = theme === 'dark' ? 'עבור לערכת נושא בהירה' : 'עבור לערכת נושא כהה'
  const icon = theme === 'dark' ? <SunIcon /> : <MoonIcon />

  const button = (
    <button
      type="button"
      id="theme-toggle"
      className="flex items-center justify-center w-[48px] h-[48px] rounded-full border border-ig-border bg-ig-panel text-ig-text cursor-pointer shadow-[0_4px_16px_rgba(0,0,0,0.25)] [transition:background_0.25s_ease,border-color_0.25s_ease,transform_0.15s_ease] hover:-translate-y-[2px] hover:border-ig-blue-bright max-ig-mobile:w-[44px] max-ig-mobile:h-[44px]"
      onClick={toggle}
      aria-label={ariaLabel}
      title={theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}
    >
      {icon}
    </button>
  )

  return button
}

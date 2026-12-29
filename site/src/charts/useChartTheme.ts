import { useEffect, useState } from 'react'
import type { ChartTheme } from './chartTokens'

function readTheme(): ChartTheme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** The theme for what is drawn in code. It follows right after the page itself, so the page doesn't wait for the charts and the map. */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(readTheme)

  useEffect(() => {
    const target = document.documentElement
    // The timeout lets the page be drawn in its new colors first.
    const observer = new MutationObserver(() => requestAnimationFrame(() => setTimeout(() => setTheme(readTheme()))))
    observer.observe(target, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  return theme
}

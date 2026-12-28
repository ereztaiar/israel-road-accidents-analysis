export type ChartTheme = 'dark' | 'light'

// Red, teal, sand, as on an old election poster. They are duller than usual on purpose. Neighbours were checked
// with the dataviz validator and stay apart for color-blind readers. Sand is pale, so its values are also written.
export const categoricalPalette: Record<ChartTheme, string[]> = {
  light: ['#c9504a', '#1f5f6b', '#b39a5e'],
  dark: ['#de6660', '#3f93a3', '#c4b184'],
}

export const chartChrome: Record<ChartTheme, { muted: string; gridline: string; baseline: string; paper: string }> = {
  light: { muted: '#665f4d', gridline: '#d9cfb8', baseline: '#1f5f6b', paper: '#faf7f0' },
  dark: { muted: '#c2bca9', gridline: '#3b5053', baseline: '#6fa3ab', paper: '#1c3338' },
}

/** The thick ground line that the bars stand on. */
export const groundLine = (theme: ChartTheme) => ({ stroke: chartChrome[theme].baseline, strokeWidth: 4 })

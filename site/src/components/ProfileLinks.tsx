const links = [
  {
    label: 'Kaggle',
    url: 'https://www.kaggle.com/ereztaiar',
    icon: 'M18.825 23.859c-.166.146-.436.242-.68.242H16.03c-.336 0-.65-.155-.86-.42l-4.978-6.221-1.394 1.31v4.796a.516.516 0 0 1-.517.517H5.708a.517.517 0 0 1-.517-.517V.517A.517.517 0 0 1 5.708 0h2.573c.286 0 .517.231.517.517v14.762l5.943-6.038c.196-.2.463-.31.744-.31h2.548c.24 0 .456.144.548.365.093.222.043.478-.126.65l-6.225 6.267 6.607 8.037c.174.21.207.502.087.744a.633.633 0 0 1-.204.865z',
  },
  {
    label: 'LinkedIn',
    url: 'https://www.linkedin.com/in/erez-taiar/',
    icon: 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.114 20.452H3.56V9h3.554v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  },
  {
    label: 'GitHub',
    url: 'https://github.com/ereztaiar',
    icon: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.333-1.755-1.333-1.755-1.089-.744.084-.729.084-.729 1.205.084 1.84 1.237 1.84 1.237 1.07 1.834 2.807 1.304 3.492.997.108-.775.42-1.305.762-1.605-2.665-.303-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  },
]

/** Round links in the corner, above the light/dark button. On phones they would cover the page, so they come at its end. */
export function ProfileLinks() {
  return (
    <nav aria-label="קישורים" className="fixed z-50 bottom-[144px] end-[28px] grid gap-[10px] max-ig-mobile:static max-ig-mobile:flex max-ig-mobile:justify-center max-ig-mobile:pt-[8px] max-ig-mobile:pb-[28px]">
      {links.map(({ label, url, icon }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} (נפתח בלשונית חדשה)`}
          title={label}
          className="flex items-center justify-center w-[48px] h-[48px] rounded-full border border-ig-border bg-ig-panel text-ig-text shadow-[0_4px_16px_rgba(0,0,0,0.25)] [transition:border-color_0.25s_ease,transform_0.15s_ease] hover:-translate-y-[2px] hover:border-ig-blue-bright max-ig-mobile:w-[44px] max-ig-mobile:h-[44px]"
        >
          <svg className="w-[20px] h-[20px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={icon} />
          </svg>
        </a>
      ))}
    </nav>
  )
}

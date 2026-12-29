// Puts the text of the page in dist/index.html, for search engines and tools that don't run JavaScript. Part of: npm run build
// In the browser React draws the page again from the start, so the map and the charts are not part of this.
import { readFileSync, writeFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer, resolveConfig } from 'vite'

// The page reads these while it is drawn. The values are those of a first visit.
const browser = {
  localStorage: { getItem: () => null, setItem() {} },
  location: { hostname: '' },
  matchMedia: () => ({ matches: false }),
  document: { documentElement: { dataset: {}, hasAttribute: () => false } },
}
for (const [name, value] of Object.entries(browser)) Object.defineProperty(globalThis, name, { value, configurable: true })
globalThis.window = globalThis

const file = new URL('../dist/index.html', import.meta.url)
const { base } = await resolveConfig({}, 'build') // the address of the published site, for the links
const server = await createServer({ base, server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
try {
  const { default: App } = await server.ssrLoadModule('/src/App.tsx')
  const page = renderToString(createElement(App))
  const html = readFileSync(file, 'utf-8')
  const empty = '<div id="root"></div>'
  if (!html.includes(empty) || !page.includes('<h1') || page.includes('/src/')) throw new Error('The page text could not be added to dist/index.html')
  writeFileSync(file, html.replace(empty, () => `<div id="root">${page}</div>`))
  console.log(`Page text added to index.html (${Math.round(page.length / 1024)} kB)`)
} finally {
  await server.close()
}

// Checks that nothing is sent to Google Analytics without consent: npm test
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })

/** A new visit: its own storage, scripts and events. */
async function visit(hostname, consent) {
  const stored = { 'accidents-analytics': consent }
  const scripts = []
  const browser = {
    location: { hostname, reload() {} },
    localStorage: { getItem: (key) => stored[key] ?? null, setItem: (key, value) => { stored[key] = value } },
    document: { cookie: '', createElement: () => ({}), head: { append: (script) => scripts.push(script.src) } },
    window: {},
  }
  for (const [name, value] of Object.entries(browser)) Object.defineProperty(globalThis, name, { value, configurable: true })
  server.moduleGraph.invalidateAll()
  const analytics = await server.ssrLoadModule('/src/analytics.ts')
  const events = () => (browser.window.dataLayer ?? []).map((sent) => [...sent]).filter(([kind]) => kind === 'event')
  return { ...analytics, scripts, events }
}

try {
  const published = 'ereztaiar.github.io'
  for (const [hostname, consent] of [[published, undefined], [published, 'denied'], ['localhost', 'granted']]) {
    const page = await visit(hostname, consent)
    page.startAnalytics()
    assert.equal(page.sendEvent('theme_change', { theme: 'dark' }), false)
    assert.deepEqual([page.scripts, page.events()], [[], []], `${hostname} ${consent}`)
  }

  const page = await visit(published, 'granted')
  assert.equal(page.sendEvent('map_guide_open'), false) // not started yet
  page.startAnalytics()
  assert.equal(page.scripts.length, 1)
  assert.equal(page.sendEvent('theme_change', { theme: 'dark' }), true)
  assert.deepEqual(page.events(), [['event', 'theme_change', { theme: 'dark' }]])
  page.saveConsent('denied')
  assert.equal(page.sendEvent('map_guide_open'), false)
  assert.equal(page.events().length, 1)
  console.log('Analytics: passed')
} finally {
  await server.close()
}

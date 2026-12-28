// Google Analytics. It loads only on the published site, and only after the visitor agrees.
const MEASUREMENT_ID = 'G-N0KYQHG3E2'
const PUBLISHED_HOST = 'ereztaiar.github.io'
const STORAGE_KEY = 'accidents-analytics'

export type Consent = 'granted' | 'denied'

/** False on localhost and in copies of the site, so their visits are not counted. */
export const analyticsAvailable = location.hostname === PUBLISHED_HOST

export function readConsent(): Consent | null {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === 'granted' || stored === 'denied' ? stored : null
}

export function saveConsent(consent: Consent) {
  localStorage.setItem(STORAGE_KEY, consent)
}

let started = false

export function startAnalytics() {
  if (started || !analyticsAvailable || readConsent() !== 'granted') return
  started = true
  const page = window as unknown as { dataLayer: unknown[] }
  page.dataLayer = page.dataLayer ?? []
  // Google's script expects the arguments object itself, not an array.
  function gtag(..._args: unknown[]) {
    page.dataLayer.push(arguments)
  }
  gtag('js', new Date())
  gtag('config', MEASUREMENT_ID, { allow_google_signals: false, allow_ad_personalization_signals: false })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`
  document.head.append(script)
}

/** Deletes the cookies of Google Analytics, and reloads the page so its script stops. */
export function stopAnalytics() {
  if (!started) return
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0]
    if (name === '_ga' || name.startsWith('_ga_')) {
      for (const domain of ['', `; domain=${location.hostname}`, `; domain=.${location.hostname}`]) {
        document.cookie = `${name}=; path=/; max-age=0${domain}`
      }
    }
  }
  location.reload()
}

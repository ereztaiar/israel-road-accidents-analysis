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

/**
 * What visitors do on the page, besides opening it. Never add what someone typed or said, or a value taken from it:
 * a question can hold anything, also personal details.
 */
interface Events {
  question_asked: { input_method: 'typed' | 'voice' | 'example'; result: 'answered' | 'not_understood' | 'year_not_in_data' }
  map_filter: { filter_name: string; filter_value: string }
  /** Picked in a list or in the road search, not by a question. */
  map_select: { place_type: 'road' | 'junction' | 'region'; place_name: string; selected_from: 'list' | 'search' }
  section_reached: { section: string }
  map_guide_open: Record<string, never>
  theme_change: { theme: string }
  accessibility_open: Record<string, never>
}

let started = false

// Google's script expects the arguments object itself, not an array.
function gtag(..._args: unknown[]) {
  const page = window as unknown as { dataLayer?: unknown[] }
  page.dataLayer = page.dataLayer ?? []
  page.dataLayer.push(arguments)
}

/** Sends nothing before the visitor agrees, or after a change of mind. Tells whether it was sent. */
export function sendEvent<Name extends keyof Events>(name: Name, ...[details]: Events[Name] extends Record<string, never> ? [] : [Events[Name]]) {
  if (!started || readConsent() !== 'granted') return false
  gtag('event', name, details ?? {})
  return true
}

export function startAnalytics() {
  if (started || !analyticsAvailable || readConsent() !== 'granted') return
  started = true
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

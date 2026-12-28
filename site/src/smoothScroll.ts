import { wantsNoMotion } from './components/Accessibility/settings'

const duration = 650

/**
 * Scrolls to an element in the same short time, however far it is. The browser's own smooth scroll took over
 * two seconds on this page. A wheel, a touch or a key stops it.
 */
export function smoothScrollTo(element: HTMLElement) {
  // The accessibility menu can enlarge the page, and the margin with it.
  const offset = (parseFloat(getComputedStyle(element).scrollMarginTop) || 0) * (element.currentCSSZoom ?? 1)
  // Read again on every frame, because the page can change its height on the way.
  const target = () => Math.min(element.getBoundingClientRect().top + window.scrollY - offset, document.documentElement.scrollHeight - window.innerHeight)
  if (wantsNoMotion()) {
    window.scrollTo(0, target())
    return
  }

  const from = window.scrollY
  let start: number | null = null
  let frame = 0
  const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
  const stop = () => {
    cancelAnimationFrame(frame)
    userEvents.forEach((name) => window.removeEventListener(name, stop))
  }
  const step = (now: number) => {
    start ??= now
    const progress = Math.min((now - start) / duration, 1)
    const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
    window.scrollTo(0, from + (target() - from) * eased)
    if (progress < 1) frame = requestAnimationFrame(step)
    else stop()
  }
  userEvents.forEach((name) => window.addEventListener(name, stop, { passive: true }))
  frame = requestAnimationFrame(step)
}

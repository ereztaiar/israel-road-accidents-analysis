import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { sendEvent } from '../analytics'
import { smoothScrollTo } from '../smoothScroll'

/** Poster inks. Cream text is readable on each of them (contrast of at least 4.7). */
const inks = ['#7a4a2b', '#1f5f6b', '#8a6d1f', '#c0443f', '#7d4a61', '#5c6b2f']

/** How many tabs away the mouse still has an effect. */
const reach = 2

/**
 * Colored tabs on the right edge, halfway up the screen. They swell around the mouse, as in the Mac Dock: most of all
 * the tab under it, and its neighbours less. On a phone it is a slim bar at the top. The current section is marked.
 */
export function SectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  const [current, setCurrent] = useState<string | null>(null)
  const [pointer, setPointer] = useState<number | null>(null) // where the mouse is, counted in tabs from the top
  const [focused, setFocused] = useState<number | null>(null) // the tab reached with the keyboard
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    // The section that crosses the middle of the screen is the current one.
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) setCurrent(target.id)
        else setCurrent((id) => (id === target.id ? null : id))
      }
    }, { rootMargin: '-50% 0px -50% 0px' })
    for (const { id } of sections) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [sections])

  // Once per visit, and only after a moment there, so sections that were scrolled past are not counted.
  const counted = useRef(new Set<string>())
  useEffect(() => {
    if (!current || counted.current.has(current)) return
    const timer = setTimeout(() => {
      if (sendEvent('section_reached', { section: current })) counted.current.add(current)
    }, 1500)
    return () => clearTimeout(timer)
  }, [current])

  const jump = (event: MouseEvent, id: string) => {
    const element = document.getElementById(id)
    // A click that opens a new tab or window stays with the browser.
    if (!element || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (window.location.hash !== `#${id}`) window.history.pushState(null, '', `#${id}`)
    // The next Tab key goes on from the section.
    element.tabIndex = -1
    element.focus({ preventScroll: true })
    smoothScrollTo(element)
  }

  const follow = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !list.current) return
    // Inside the tab that is under the mouse, at its present size, so the swollen tab is always the one being pointed at.
    const index = [...list.current.children].findIndex((item) => event.clientY < item.getBoundingClientRect().bottom)
    if (index < 0) return
    const box = list.current.children[index].getBoundingClientRect()
    setPointer(index + Math.min(Math.max((event.clientY - box.top) / box.height, 0), 1))
  }

  /** 0 for a tab at rest, up to 1 for the tab in the middle of the swell. */
  const swell = (index: number) => {
    const center = pointer ?? (focused === null ? null : focused + 0.5)
    if (center === null) return 0
    const distance = Math.abs(index + 0.5 - center)
    return distance >= reach ? 0 : (1 + Math.cos((Math.PI * distance) / reach)) / 2
  }

  return (
    <nav
      aria-label="חלקי העמוד"
      className="z-30 ig-mobile:fixed ig-mobile:start-0 ig-mobile:inset-y-0 ig-mobile:flex ig-mobile:items-center ig-mobile:pointer-events-none max-ig-mobile:sticky max-ig-mobile:top-0 max-ig-mobile:bg-ig-panel max-ig-mobile:border-b-[1.5px] max-ig-mobile:border-ig-line max-ig-mobile:overflow-x-auto"
    >
      <ul
        ref={list}
        className="flex m-0 p-0 list-none ig-mobile:flex-col ig-mobile:items-start ig-mobile:h-[372px] ig-mobile:max-h-full max-ig-mobile:min-w-max max-ig-mobile:justify-around"
        onPointerMove={follow}
        onPointerLeave={() => setPointer(null)}
      >
        {sections.map(({ id, label }, index) => (
          <li
            key={id}
            style={{ '--swell': swell(index), '--ink': inks[index % inks.length] } as CSSProperties}
            className="ig-mobile:pointer-events-auto ig-mobile:min-h-0 ig-mobile:py-[2px] ig-mobile:basis-0 ig-mobile:grow-[calc(1+0.7*var(--swell))] ig-mobile:transition-[flex-grow] ig-mobile:duration-150 ig-mobile:ease-out motion-reduce:transition-none"
          >
            <a
              href={`#${id}`}
              aria-current={current === id ? 'location' : undefined}
              onClick={(event) => jump(event, id)}
              onFocus={(event) => event.target.matches(':focus-visible') && setFocused(index)}
              onBlur={() => setFocused(null)}
              className="menu-tab flex items-center h-full no-underline"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

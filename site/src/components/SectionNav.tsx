import { useEffect, useState } from 'react'

/** A slim bar that stays at the top of the page. The current section is marked while scrolling. */
export function SectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  const [current, setCurrent] = useState<string | null>(null)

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

  return (
    <nav aria-label="חלקי העמוד" className="sticky top-0 z-30 bg-ig-panel border-b-[1.5px] border-ig-line">
      <ul className="flex justify-center gap-[28px] m-0 p-0 list-none max-ig-mobile:gap-0 max-ig-mobile:justify-around">
        {sections.map(({ id, label }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current === id ? 'location' : undefined}
              className="block px-[10px] py-[9px] text-[15px] text-ig-text no-underline border-b-[3px] border-transparent hover:border-ig-border aria-[current]:border-ig-red aria-[current]:font-semibold"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

import { useEffect, useRef, useState, type ReactNode } from 'react'

interface RevealProps {
  children: ReactNode
  /** Where it slides in from. */
  from?: 'top' | 'right' | 'bottom'
  /** Milliseconds, so neighbours come in one after the other. */
  delay?: number
  className?: string
}

/** Slides and fades its content in, each time it is scrolled into view, from above or from below. */
export function Reveal({ children, from = 'bottom', delay = 0, className = '' }: RevealProps) {
  const element = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  const [side, setSide] = useState(from)

  useEffect(() => {
    if (!element.current) return
    const enter = new IntersectionObserver((entries) => {
      if (entries[entries.length - 1].isIntersecting) setShown(true)
    }, { rootMargin: '0px 0px -8% 0px' })
    // It hides only when it is well outside the screen. The gap is larger than the slide itself,
    // so the slide can't move it back into view and make it flicker.
    const leave = new IntersectionObserver((entries) => {
      const last = entries[entries.length - 1]
      if (last.isIntersecting) return
      setShown(false)
      if (from !== 'right') setSide(last.boundingClientRect.top < 0 ? 'top' : from)
    }, { rootMargin: '80px 0px 80px 0px' })
    enter.observe(element.current)
    leave.observe(element.current)
    return () => {
      enter.disconnect()
      leave.disconnect()
    }
  }, [from])

  return (
    <div ref={element} className={`reveal min-w-0 ${className}`} data-from={side} data-shown={shown} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}

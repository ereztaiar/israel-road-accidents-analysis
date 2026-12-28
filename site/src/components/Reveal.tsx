import { useEffect, useRef, useState, type ReactNode } from 'react'

interface RevealProps {
  children: ReactNode
  /** Where it slides in from. */
  from?: 'top' | 'right' | 'bottom'
  /** Milliseconds, so neighbours come in one after the other. */
  delay?: number
  className?: string
}

/** Slides and fades its content in, once, when it is first scrolled into view. */
export function Reveal({ children, from = 'bottom', delay = 0, className = '' }: RevealProps) {
  const element = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!element.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setShown(true)
      observer.disconnect()
    }, { rootMargin: '0px 0px -8% 0px' })
    observer.observe(element.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={element} className={`reveal min-w-0 ${className}`} data-from={from} data-shown={shown} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  )
}

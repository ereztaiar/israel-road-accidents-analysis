import { useId, useRef, useState } from 'react'

/**
 * An "i" that explains the number beside it: on hover, on a tap, or when reached with the keyboard.
 * The text is as wide as the nearest `relative` parent, so it never leaves its column.
 */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const id = useId()
  const hovering = useRef(false)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="grid place-items-center w-[32px] h-[32px] text-ig-text-muted hover:text-ig-text cursor-help"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(event) => {
          hovering.current = event.pointerType === 'mouse'
          if (hovering.current) setOpen(true)
        }}
        onPointerLeave={(event) => {
          hovering.current = false
          if (event.pointerType === 'mouse') setOpen(false)
        }}
        onClick={(event) => {
          event.currentTarget.focus() // Safari doesn't, and leaving the button is what closes the text
          if (!hovering.current) setOpen(!open)
        }}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setOpen(true) }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false) }}
      >
        <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.500" />
          <path d="M12 11v6M12 7.200v.1" />
        </svg>
      </button>
      {open && (
        <div id={id} role="tooltip" className="absolute z-20 top-full inset-x-0 px-[14px] py-[10px] bg-ig-bg text-ig-text border-[1.5px] border-ig-line text-[14px] leading-[1.55] shadow-lg drop-in">
          {text}
        </div>
      )}
    </>
  )
}

import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { formatNumber } from '../charts/ChartCard'

const SHOWN = 8

export interface RoadOption {
  number: number
  count: number
}

interface RoadSearchProps {
  /** The roads with the most accidents first: that is the order of the suggestions. */
  options: RoadOption[]
  value: number | null
  onChange: (number: number | null) => void
}

export function RoadSearch({ options, value, onChange }: RoadSearchProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState<string | null>(null) // null = not searching, show the chosen road
  const [active, setActive] = useState(0)

  const query = (text ?? '').replace(/\D/g, '')
  // The exact road first, then the ones that start with what was typed.
  const matches = options
    .filter(({ number }) => String(number).startsWith(query))
    .sort((a, b) => Number(String(b.number) === query) - Number(String(a.number) === query))
  const shown = matches.slice(0, SHOWN)
  const open = text !== null

  const choose = (number: number) => {
    onChange(number)
    // Leaving the box closes the list, and the next click starts a new search.
    input.current?.blur()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') input.current?.blur()
    if (event.key === 'Enter' && open && shown[active]) choose(shown[active].number)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(Math.max(0, Math.min(shown.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))))
    }
  }

  return (
    <div className="relative">
      <input
        ref={input}
        type="text"
        inputMode="numeric"
        role="combobox"
        aria-label="חיפוש כביש"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && shown[active] ? `${id}-${shown[active].number}` : undefined}
        autoComplete="off"
        placeholder="חיפוש כביש"
        className="w-[calc(170px/var(--size,1))] ps-[10px] pe-[34px] py-[6px] ticket-small bg-ig-panel text-ig-text text-[14px]"
        value={text ?? (value === null ? '' : `כביש ${value}`)}
        onFocus={() => {
          setText('')
          setActive(0)
        }}
        onBlur={() => setText(null)}
        onChange={(event) => {
          setText(event.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      {value !== null && !open && (
        <button
          type="button"
          aria-label="ביטול הסינון"
          title="ביטול הסינון"
          className="absolute end-0 top-0 h-full w-[34px] cursor-pointer text-[20px] leading-none text-ig-amber-text"
          onClick={() => onChange(null)}
        >
          ×
        </button>
      )}
      {open && (
        <div className="drop-in absolute z-10 top-full mt-[4px] w-[230px] border-[1.5px] border-ig-line bg-ig-panel text-[14px] shadow-[3px_3px_0_var(--ig-red)]">
          <ul id={`${id}-list`} role="listbox" aria-label="כבישים" className="m-0 p-0 list-none">
            {shown.map(({ number, count }, index) => (
              <li
                key={number}
                id={`${id}-${number}`}
                role="option"
                aria-selected={index === active}
                className="flex justify-between gap-[10px] px-[10px] py-[6px] cursor-pointer aria-selected:bg-ig-red aria-selected:text-[#fffaf0]"
                onMouseEnter={() => setActive(index)}
                // Before the input loses focus, which would close the list.
                onMouseDown={(event) => {
                  event.preventDefault()
                  choose(number)
                }}
              >
                <span>כביש {number}</span>
                <span className="opacity-75">{formatNumber(count)}</span>
              </li>
            ))}
          </ul>
          {(shown.length === 0 || matches.length > SHOWN) && (
            <div className="px-[10px] py-[6px] text-[13px] text-ig-text-muted border-t border-ig-border">
              {shown.length === 0 ? 'אין תאונות בכביש כזה' : `ועוד ${formatNumber(matches.length - SHOWN)}. הקלידו מספר לצמצום`}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

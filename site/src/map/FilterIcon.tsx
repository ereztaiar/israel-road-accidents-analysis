import type { ReactNode } from 'react'

// Drawn on a 24 x 24 grid with one line width, in the color of the text beside them.
const dot = (cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />

const icons = {
  heat: <path d="M12 2.5c.8 4 6 6 6 11.5a6 6 0 0 1-12 0c0-2.600 1.600-4 2.600-6 1.200.8 1.800 1.800 2 3 1.400-2 2-5 1.400-8.500z" />,
  hotspots: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" />{dot(12, 12, 1.8)}</>,
  // A police badge, because these are police regions: a shield with a six-pointed star.
  regions: <><path d="M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500-5-2-8.500-5.500-8.500-10.500V5z" /><path d="M12 6.500l4.200 7.200H7.800zM12 16.300l4.200-7.200H7.800z" fill="currentColor" stroke="none" /></>,
  everyone: <><circle cx="8.500" cy="7.500" r="3.300" /><path d="M2.500 20c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500M15.500 4.500a3.300 3.300 0 0 1 0 6M17.500 14c2.500.7 4 3 4 6" /></>,
  pedestrian: <>{dot(13, 3.8, 2.3)}<path d="M12.500 8.500l-1.500 6 3.500 3 1 4.500M11 14.500L9.500 18l-3 4M12.500 8.500L8 10.500l-1 3.500M12.500 8.500l2.500 3.500 3.500 1" /></>,
  vehicle: <><path d="M5 11l2-5.500h10L19 11M3.500 11h17v6.500h-17zM5.500 17.500V20M18.500 17.500V20" />{dot(7.3, 14.3, 1.3)}{dot(16.7, 14.3, 1.3)}</>,
  accidents: <path d="M12 2l2.200 5.300L19.500 5l-2.200 5.200L22 12l-4.700 1.800 2.200 5.200-5.300-2.300L12 22l-2.200-5.300L4.500 19l2.200-5.200L2 12l4.700-1.800L4.500 5l5.300 2.300z" />,
  // A memorial candle.
  fatal: <><path d="M12 2.500c2.200 2.500 2.800 3.800 2.800 5a2.800 2.800 0 0 1-5.600 0c0-1.200.6-2.500 2.800-5zM12 10.300V13M6.500 13h11l-1 8.500h-9z" /></>,
  severe: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  light: <><path d="M3.800 14.200L14.200 3.800a4.240 4.240 0 0 1 6 6L9.800 20.200a4.240 4.240 0 0 1-6-6zM8.700 9.300l6 6" />{dot(12, 10.6, 1)}{dot(12, 13.6, 1)}</>,
  year: <path d="M3.500 5.500h17v15h-17zM3.500 10h17M8 2.500v5M16 2.500v5" />,
  month: <><path d="M3.500 5.500h17v15h-17zM3.500 10h17M8 2.500v5M16 2.500v5" />{dot(12, 15.2, 2.4)}</>,
  cities: <path d="M3 21V10h6v11M9 21V3h7v18M16 21V8.500h5V21M1.500 21h21M12.500 7v.5M12.500 11v.5M12.500 15v.5" />,
  routes: <><circle cx="5" cy="18.500" r="2.500" /><circle cx="19" cy="5.500" r="2.500" /><path d="M7.500 18.500H15a3.250 3.250 0 0 0 0-6.500H9a3.250 3.250 0 0 1 0-6.500h7.500" /></>,
  roads: <path d="M8 3L3.500 21M16 3l4.500 18M12 4v3M12 10.500v3M12 17v4" />,
  junctions: <path d="M9 2.500V9H2.500M15 2.500V9h6.500M9 21.500V15H2.500M15 21.500V15h6.500" />,
  country: <path d="M9 3.500H3.500V9M15 3.500h5.500V9M9 20.500H3.500V15M15 20.500h5.500V15" />,
  pin: <><path d="M12 21.500c-4.500-5-7-8.500-7-12a7 7 0 0 1 14 0c0 3.500-2.500 7-7 12z" />{dot(12, 9.5, 2.4)}</>,
  filters: <><path d="M3 7h9M18 7h3M3 17h3M12 17h9" /><circle cx="15" cy="7" r="2.800" /><circle cx="9" cy="17" r="2.800" /></>,
  reset: <path d="M4 4v5.500h5.500M4.600 9.500A8.250 8.250 0 1 1 4 14" />,
} satisfies Record<string, ReactNode>

export type FilterIconName = keyof typeof icons

export function FilterIcon({ name }: { name: FilterIconName }) {
  return (
    <svg className="w-[17px] h-[17px] flex-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {icons[name]}
    </svg>
  )
}

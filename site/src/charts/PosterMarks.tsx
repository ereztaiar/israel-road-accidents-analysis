/** A five-pointed star around (x, y). */
export function Star({ x, y, size = 8, fill }: { x: number; y: number; size?: number; fill: string }) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 ? size * 0.42 : size
    const angle = (Math.PI / 5) * i - Math.PI / 2
    return `${(x + radius * Math.cos(angle)).toFixed(2)},${(y + radius * Math.sin(angle)).toFixed(2)}`
  })
  return <polygon points={points.join(' ')} fill={fill} />
}

interface FlagProps {
  x: number
  y: number
  text: string
  color: string
  paper: string
  /** Which way the flag flies from its pole. */
  side: 'left' | 'right'
}

/** A small flag on a pole that stands on the point (x, y), with a value on it. */
export function Flag({ x, y, text, color, paper, side }: FlagProps) {
  const width = text.length * 7.5 + 14
  const left = side === 'right' ? x : x - width
  return (
    <g>
      <line x1={x} x2={x} y1={y} y2={y - 32} stroke={paper} strokeWidth={5} />
      <rect x={left} y={y - 33} width={width} height={20} fill={color} stroke={paper} strokeWidth={1.5} />
      <line x1={x} x2={x} y1={y} y2={y - 33} stroke={color} strokeWidth={2} />
      <text x={left + width / 2} y={y - 18.5} textAnchor="middle" fontSize={12} fontWeight={600} fill="#fffaf0">{text}</text>
    </g>
  )
}

/** Three leaves, or a dot between two leaves, for above and below the title. */
export function Ornament({ kind }: { kind: 'dot' | 'drop' }) {
  return kind === 'dot' ? (
    <svg width="110" height="16" viewBox="0 0 110 16" aria-hidden="true">
      <path d="M0 8Q20 0 38 5V11Q20 16 0 8ZM110 8Q90 0 72 5V11Q90 16 110 8Z" fill="var(--ig-line)" />
      <circle cx="55" cy="8" r="7" fill="var(--ig-red)" />
    </svg>
  ) : (
    <svg width="72" height="44" viewBox="0 0 72 44" aria-hidden="true">
      <path d="M36 0Q48 24 45 34A9.5 9.5 0 0 1 27 34Q24 24 36 0Z" fill="var(--ig-red)" />
      <path d="M22 32Q4 28 0 10Q20 14 22 32ZM50 32Q68 28 72 10Q52 14 50 32Z" fill="var(--ig-line)" />
    </svg>
  )
}

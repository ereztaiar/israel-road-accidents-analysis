import type { ChartDataEntry } from '../data/chartData.generated'
import { ChartCard, formatHour, formatNumber, type ColumnLabels } from './ChartCard'

const SATURDAY = 'שבת'
// On a phone the hours scroll under the names, which stay on the right.
const dayClass = 'sticky right-0 z-1 bg-ig-panel text-[13px] flex items-center justify-end ps-[6px]'
const hours = Array.from({ length: 24 }, (_, hour) => hour)

export function WeekHeatmap({ entry, labels }: { entry: ChartDataEntry; labels: ColumnLabels }) {
  const counts = new Map(entry.data.map((row) => [`${row.day}-${row.hour}`, Number(row.accidents)]))
  const days = [...new Set(entry.data.map((row) => String(row.day)))]
  const max = Math.max(...counts.values())

  return (
    <ChartCard entry={entry} labels={labels}>
      <div className="overflow-x-auto @container" tabIndex={0} role="img" aria-label={`${entry.title}. המספרים מופיעים בטבלה שמתחת.`}>
        <div className="grid gap-[2px] min-w-[640px] px-[8px]" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr)) 56px' }}>
          {days.map((day, row) => [
            // Drawn first, so it frames the whole row from behind.
            day === SATURDAY && (
              <div
                key="saturday"
                className="ticket-small border-2 border-ig-amber-text -mx-[6px] mt-[6px]"
                style={{ gridRow: row + 1, gridColumn: '1 / -1' }}
              />
            ),
            <div
              key={day}
              className={day === SATURDAY ? `${dayClass} font-semibold text-ig-amber-text mt-[12px] mb-[6px]` : `${dayClass} text-ig-text-muted`}
              style={{ gridRow: row + 1, gridColumn: 25 }}
            >
              {day}
            </div>,
            ...hours.map((hour) => {
              const count = counts.get(`${day}-${hour}`) ?? 0
              return (
                <div
                  key={`${day}-${hour}`}
                  className={`h-[30px] rounded-none hover:outline-2 hover:outline-ig-text ${day === SATURDAY ? 'mt-[12px] mb-[6px]' : ''}`}
                  style={{ gridRow: row + 1, gridColumn: hour + 1, background: `color-mix(in oklab, var(--ig-heat) ${Math.round((count / max) * 100)}%, var(--ig-bg))` }}
                  title={`יום ${day}, ${formatHour(hour)}–${String(hour).padStart(2, '0')}:59 · ${formatNumber(count)} ${labels.accidents}`}
                />
              )
            }),
          ])}
          {hours.map((hour) => (
            // Narrow charts have room only for every second hour, and a phone for every third.
            <div key={hour} style={{ gridRow: days.length + 1, gridColumn: hour + 1 }} className={`flex justify-center whitespace-nowrap text-[12px] text-ig-text-muted mt-[4px] ${hour % 2 ? '@max-[1000px]:invisible' : ''} ${hour % 3 ? 'max-ig-mobile:invisible' : 'max-ig-mobile:visible!'}`}>
              {formatHour(hour)}
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-end items-center gap-[8px] mt-[12px] text-[12px] text-ig-text-muted">
        <span>0</span>
        <span className="h-[10px] w-[140px] rounded-none" style={{ background: 'linear-gradient(to right in oklab, var(--ig-bg), var(--ig-heat))' }} />
        <span>{formatNumber(max)}</span>
      </div>
    </ChartCard>
  )
}

import type { ReactNode } from 'react'
import type { ChartDataEntry } from '../data/chartData.generated'
import { sentencePerLine } from '../lineBreaks'

export type ColumnLabels = Record<string, string>

export function formatNumber(value: unknown) {
  return typeof value === 'number' ? value.toLocaleString('he-IL') : String(value ?? '')
}

/** Explanations come from the notebooks: **text** is bold, and a line break is kept. */
function withBold(text: string) {
  return text.split('**').map((part, index) => (index % 2 ? <strong key={index} className="text-ig-text">{part}</strong> : part))
}

/** 18 -> 18:00 */
export function formatHour(hour: unknown) {
  return `${String(hour).padStart(2, '0')}:00`
}

/** A category or table value: hours as 18:00, years without a thousands separator. */
export function formatCell(column: string, value: unknown) {
  if (column === 'hour') return formatHour(value)
  return column === 'year' ? String(value) : formatNumber(value)
}

interface ChartCardProps {
  entry: ChartDataEntry
  labels: ColumnLabels
  /** What the chart shows and how to read it, one line each. */
  takeaways?: string[]
  className?: string
  children: ReactNode
}

export function ChartCard({ entry, labels, takeaways, className = '', children }: ChartCardProps) {
  return (
    <div className={`bg-ig-panel ticket px-[26px] py-[22px] h-full min-w-0 ${className}`}>
      {entry.title && <h3 className="font-poster font-normal text-[20px] leading-[1.3] text-ig-text mt-0 mb-[8px]">{entry.title}</h3>}
      <p className="text-[14px] text-ig-text-muted leading-[1.45] whitespace-pre-line mt-0 mb-[20px]">{withBold(sentencePerLine(entry.explanation))}</p>
      <div dir="ltr">{children}</div>
      {takeaways && (
        <ul className="text-[14px] text-ig-body leading-[1.55] mt-[14px] mb-0 ps-[18px] list-disc">
          {takeaways.map((line) => (
            <li key={line} className="whitespace-pre-line">{sentencePerLine(line)}</li>
          ))}
        </ul>
      )}
      <details className="mt-[14px] text-[13px] text-ig-text-muted">
        <summary className="cursor-pointer">הצגה כטבלה<span className="sr-only">: {entry.title || 'התאונות לפי מרחב'}</span></summary>
        <div className="max-h-[280px] overflow-auto mt-[10px]" tabIndex={0} role="region" aria-label={`טבלה: ${entry.title || 'התאונות לפי מרחב'}`}>
          <table className="w-full text-start">
            <thead>
              <tr>
                {entry.columns.map((column) => (
                  <th key={column} className="text-start font-semibold py-[4px] pe-[12px]">{labels[column] ?? column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entry.data.map((row, index) => (
                <tr key={index} className="border-t border-ig-border">
                  {entry.columns.map((column) => (
                    <td key={column} className="py-[4px] pe-[12px]">
                      {formatCell(column, row[column])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

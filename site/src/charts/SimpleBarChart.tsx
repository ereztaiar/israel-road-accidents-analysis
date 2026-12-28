import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ChartDataEntry } from '../data/chartData.generated'
import { ChartCard, formatCell, formatNumber, type ColumnLabels } from './ChartCard'
import { categoricalPalette, chartChrome, groundLine } from './chartTokens'
import { Star } from './PosterMarks'
import { tooltipStyle } from './tooltipStyle'
import { useChartTheme } from './useChartTheme'

interface SimpleBarChartProps {
  entry: ChartDataEntry
  labels: ColumnLabels
  categoryKey: string
  valueKey: string
  /** 'rows' = horizontal bars for long names, 'columns' = vertical bars for an ordered axis. */
  layout: 'rows' | 'columns'
  suffix?: string
  /** For a percentage: the columns it is worked out from, [part, whole]. The whole is written beside each category. */
  countKeys?: [part: string, whole: string]
}

export function SimpleBarChart({ entry, labels, categoryKey, valueKey, layout, suffix = '', countKeys }: SimpleBarChartProps) {
  const theme = useChartTheme()
  const chrome = chartChrome[theme]
  const rows = layout === 'rows'
  const [red, teal] = categoricalPalette[theme]
  const max = Math.max(...entry.data.map((row) => Number(row[valueKey])))
  // The highest bar is red, and has a star.
  const data = entry.data.map((row) => ({ ...row, fill: Number(row[valueKey]) === max ? red : teal }))
  const format = (value: unknown) => `${formatNumber(value)}${suffix}`

  const categoryAxis = { dataKey: categoryKey, tickFormatter: (value: unknown) => formatCell(categoryKey, value), axisLine: groundLine(theme), tickLine: false, tickMargin: 6 }
  const valueAxis = { type: 'number' as const, tickFormatter: format, axisLine: false, tickLine: false }
  const tick = { fill: chrome.muted, fontSize: 12 }
  // With many columns there is no room for the counts. They are still in the tooltip.
  const wholeKey = countKeys && entry.data.length <= 8 ? countKeys[1] : null

  /** The category, and under it how many accidents the percentage is based on. */
  const tickWithCount = ({ x, y, payload }: { x: number | string; y: number | string; payload: { value: unknown } }) => {
    const row = entry.data.find((item) => item[categoryKey] === payload.value)
    const count = formatNumber(row?.[wholeKey ?? ''])
    return (
      <text x={x} y={y} textAnchor={rows ? 'end' : 'middle'} fill={chrome.muted} fontSize={rows ? 13 : 12}>
        <tspan x={x} dy={rows ? -3 : 9}>{formatCell(categoryKey, payload.value)}</tspan>
        <tspan x={x} dy={16} fontSize={rows ? 11 : 10}>{rows ? `${count} ${labels[wholeKey ?? '']}` : count}</tspan>
      </text>
    )
  }

  return (
    <ChartCard entry={entry} labels={labels}>
      <ResponsiveContainer width="100%" height={rows ? entry.data.length * (wholeKey ? 46 : 34) + 20 : 280}>
        <BarChart
          aria-label={`${entry.title}. המספרים מופיעים בטבלה שמתחת.`}
          data={data}
          layout={rows ? 'vertical' : 'horizontal'}
          margin={{ top: rows ? 8 : 36, right: rows ? 72 : 8, bottom: 8, left: 8 }}
        >
          <CartesianGrid horizontal={!rows} vertical={rows} stroke={chrome.gridline} strokeDasharray="1 5" strokeLinecap="round" />
          {rows ? <XAxis {...valueAxis} hide /> : <XAxis {...categoryAxis} tick={wholeKey ? tickWithCount : tick} height={wholeKey ? 44 : 30} interval={wholeKey ? 0 : 'preserveEnd'} />}
          {rows ? (
            <YAxis {...categoryAxis} type="category" width={wholeKey ? 130 : 170} tick={wholeKey ? tickWithCount : { ...tick, fontSize: 13 }} interval={0} />
          ) : (
            <YAxis {...valueAxis} tick={tick} width={wholeKey ? 40 : 56} />
          )}
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: chrome.gridline, opacity: 0.4 }}
            labelFormatter={(value) => formatCell(categoryKey, value)}
            formatter={(value, _, item) => [
              countKeys ? `${format(value)} (${formatNumber(item.payload[countKeys[0]])} מתוך ${formatNumber(item.payload[countKeys[1]])})` : format(value),
              labels[valueKey],
            ]}
          />
          <Bar
            dataKey={valueKey}
            fill={teal}
            maxBarSize={rows ? 16 : 24}
            isAnimationActive={false}
          >
            {(rows || wholeKey) && (
              <LabelList dataKey={valueKey} position={rows ? 'right' : 'top'} formatter={format} fill="var(--ig-body)" fontSize={12} />
            )}
            <LabelList
              dataKey={valueKey}
              content={({ x, y, width, height, value }) => {
                if (Number(value) !== max) return null
                const right = Number(x) + Number(width)
                return rows
                  ? <Star x={right + 58} y={Number(y) + Number(height) / 2} fill={red} />
                  : <Star x={(Number(x) + right) / 2} y={Number(y) - (wholeKey ? 26 : 12)} fill={red} />
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div dir="rtl" className="flex flex-wrap items-center gap-x-[18px] text-[13px] text-ig-text-muted mt-[4px]">
        <span className="inline-flex items-center gap-[6px]">
          <svg width="16" height="16" aria-hidden="true"><Star x={8} y={8.5} size={7} fill={red} /></svg>
          הערך הגבוה ביותר
        </span>
        {wholeKey && !rows && <span>מתחת לציר: מספר התאונות עם נפגעים.</span>}
      </div>
    </ChartCard>
  )
}

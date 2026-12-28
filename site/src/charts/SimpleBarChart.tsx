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
}

export function SimpleBarChart({ entry, labels, categoryKey, valueKey, layout, suffix = '' }: SimpleBarChartProps) {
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

  return (
    <ChartCard entry={entry} labels={labels}>
      <ResponsiveContainer width="100%" height={rows ? entry.data.length * 34 + 20 : 280}>
        <BarChart
          data={data}
          layout={rows ? 'vertical' : 'horizontal'}
          margin={{ top: rows ? 8 : 24, right: rows ? 72 : 8, bottom: 8, left: 8 }}
        >
          <CartesianGrid horizontal={!rows} vertical={rows} stroke={chrome.gridline} strokeDasharray="1 5" strokeLinecap="round" />
          {rows ? <XAxis {...valueAxis} hide /> : <XAxis {...categoryAxis} tick={tick} />}
          {rows ? (
            <YAxis {...categoryAxis} type="category" width={170} tick={{ ...tick, fontSize: 13 }} interval={0} />
          ) : (
            <YAxis {...valueAxis} tick={tick} width={56} />
          )}
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: chrome.gridline, opacity: 0.4 }}
            labelFormatter={(value) => formatCell(categoryKey, value)}
            formatter={(value) => [format(value), labels[valueKey]]}
          />
          <Bar
            dataKey={valueKey}
            fill={teal}
            maxBarSize={rows ? 16 : 24}
            isAnimationActive={false}
          >
            {rows && (
              <LabelList dataKey={valueKey} position="right" formatter={format} fill="var(--ig-body)" fontSize={12} />
            )}
            <LabelList
              dataKey={valueKey}
              content={({ x, y, width, height, value }) => {
                if (Number(value) !== max) return null
                const right = Number(x) + Number(width)
                return rows
                  ? <Star x={right + 58} y={Number(y) + Number(height) / 2} fill={red} />
                  : <Star x={(Number(x) + right) / 2} y={Number(y) - 12} fill={teal} />
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

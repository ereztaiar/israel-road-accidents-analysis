import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ChartDataEntry } from '../data/chartData.generated'
import { ChartCard, formatNumber, type ColumnLabels } from './ChartCard'
import { categoricalPalette, chartChrome, groundLine } from './chartTokens'
import { tooltipStyle } from './tooltipStyle'
import { useChartTheme } from './useChartTheme'

interface StackedBarChartProps {
  entry: ChartDataEntry
  labels: ColumnLabels
  categoryKey: string
  /** Bottom to top. Colors go by this order, so list shared series first to match a neighbouring chart. */
  valueKeys: string[]
  /** Column with the sum, written above each bar. */
  totalKey: string
}

export function StackedBarChart({ entry, labels, categoryKey, valueKeys, totalKey }: StackedBarChartProps) {
  const theme = useChartTheme()
  const chrome = chartChrome[theme]
  const tick = { fill: chrome.muted, fontSize: 12 }
  const last = valueKeys.length - 1

  return (
    <ChartCard entry={entry} labels={labels}>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart aria-label={`${entry.title}. המספרים מופיעים בטבלה שמתחת.`} data={entry.data} margin={{ top: 20, right: 8, bottom: 8, left: 8 }}>
          <CartesianGrid vertical={false} stroke={chrome.gridline} strokeDasharray="1 5" strokeLinecap="round" />
          <XAxis dataKey={categoryKey} tick={tick} axisLine={groundLine(theme)} tickLine={false} tickMargin={6} />
          <YAxis tick={tick} tickFormatter={formatNumber} axisLine={false} tickLine={false} width={56} />
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: chrome.gridline, opacity: 0.4 }}
            formatter={(value, name, item) => [
              `${formatNumber(value)} (${((Number(value) / Number(item.payload[totalKey])) * 100).toFixed(1)}%)`, name,
            ]}
          />
          <Legend itemSorter={null} formatter={(name) => <span style={{ color: 'var(--ig-body)', fontSize: 13 }}>{name}</span>} />
          {valueKeys.map((key, index) => (
            <Bar
              key={key}
              dataKey={key}
              name={labels[key]}
              stackId="stack"
              fill={categoricalPalette[theme][index]}
              // A thin line in the card's color separates the parts.
              stroke="var(--ig-panel)"
              strokeWidth={1}
              maxBarSize={40}
              isAnimationActive={false}
            >
              {index === last && (
                <LabelList dataKey={totalKey} position="top" formatter={formatNumber} fill="var(--ig-body)" fontSize={12} />
              )}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

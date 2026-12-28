import { Area, AreaChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ChartDataEntry } from '../data/chartData.generated'
import { ChartCard, formatNumber, type ColumnLabels } from './ChartCard'
import { categoricalPalette, chartChrome, groundLine } from './chartTokens'
import { Flag } from './PosterMarks'
import { tooltipStyle } from './tooltipStyle'
import { useChartTheme } from './useChartTheme'

interface TrendChartProps {
  entry: ChartDataEntry
  labels: ColumnLabels
  categoryKey: string
  /** Colors go by this order. The areas overlap, so the smallest series must come first: it is drawn in front. */
  valueKeys: string[]
  takeaways?: string[]
}

/** From 0 to just above the highest value, in about five round steps. */
function roundTicks(max: number) {
  const rough = max / 5
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

export function TrendChart({ entry, labels, categoryKey, valueKeys, takeaways }: TrendChartProps) {
  const theme = useChartTheme()
  const chrome = chartChrome[theme]
  const tick = { fill: chrome.muted, fontSize: 12 }
  const last = entry.data.length - 1
  const ticks = roundTicks(Math.max(...entry.data.flatMap((row) => valueKeys.map((key) => Number(row[key])))))

  return (
    <ChartCard entry={entry} labels={labels} takeaways={takeaways}>
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart aria-label={`${entry.title}. המספרים מופיעים בטבלה שמתחת.`} data={entry.data} margin={{ top: 36, right: 24, bottom: 8, left: 8 }}>
          <CartesianGrid stroke={chrome.gridline} strokeDasharray="1 5" strokeLinecap="round" vertical={false} />
          <XAxis dataKey={categoryKey} tick={tick} axisLine={groundLine(theme)} tickLine={false} tickMargin={6} />
          <YAxis tick={tick} tickFormatter={formatNumber} axisLine={false} tickLine={false} width={56} domain={[0, ticks[ticks.length - 1]]} ticks={ticks} />
          <Tooltip {...tooltipStyle} cursor={{ stroke: chrome.muted, strokeDasharray: '2 4' }} formatter={(value, name) => [formatNumber(value), name]} />
          <Legend formatter={(name) => <span style={{ color: 'var(--ig-body)', fontSize: 13 }}>{name}</span>} />
          {[...valueKeys].reverse().map((key) => {
            const color = categoricalPalette[theme][valueKeys.indexOf(key)]
            return (
              <Area
                key={key}
                dataKey={key}
                name={labels[key]}
                type="linear"
                fill={color}
                fillOpacity={1}
                stroke={color}
                legendType="rect"
                activeDot={{ r: 5, fill: color, stroke: chrome.paper, strokeWidth: 2 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey={key}
                  content={({ x, y, index, value }) =>
                    index === 0 || index === last ? (
                      <Flag x={Number(x)} y={Number(y)} text={formatNumber(value)} color={color} paper={chrome.paper} side={index === 0 ? 'right' : 'left'} />
                    ) : null
                  }
                />
              </Area>
            )
          })}
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

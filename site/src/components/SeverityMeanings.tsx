import { categoricalPalette } from '../charts/chartTokens'
import { useChartTheme } from '../charts/useChartTheme'
import { FilterIcon } from '../map/FilterIcon'
import { severityMeaning } from '../severity'

const levels = [
  { key: 'fatal', label: 'תאונה קטלנית' },
  { key: 'severe', label: 'תאונה קשה' },
  { key: 'light', label: 'תאונה קלה' },
] as const

/** Explains the three severities, in the colors they have in the charts. */
export function SeverityMeanings() {
  const colors = categoricalPalette[useChartTheme()]
  return (
    <section aria-labelledby="severity-title" className="mt-[30px] text-start">
      <h2 id="severity-title" className="font-poster font-normal text-[20px] leading-[1.3] text-ig-text mt-0 mb-[12px]">מה אומרת כל רמת חומרה?</h2>
      <dl className="m-0 grid grid-cols-3 gap-[20px] max-ig-mobile:grid-cols-1 max-ig-mobile:gap-[14px]">
        {levels.map(({ key, label }, index) => (
          <div key={key} className="ps-[14px] border-s-[5px]" style={{ borderColor: colors[index] }}>
            <dt className="flex items-center gap-[6px] text-[16px] font-semibold text-ig-text"><FilterIcon name={key} />{label}</dt>
            <dd className="m-0 mt-[2px] text-[15px] leading-[1.55] text-ig-body text-pretty">{severityMeaning[key]}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

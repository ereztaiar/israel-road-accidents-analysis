import { formatNumber } from '../charts/ChartCard'
import type { Localities } from './accidents'

/** 2020-01, 2020-06, 2022-05 -> 2020: 1, 6 and 2022: 5 */
function byYear(months: string[]) {
  const years = [...new Set(months.map((month) => month.slice(0, 4)))]
  return years.map((year) => `${year}: ${months.filter((month) => month.startsWith(year)).map((month) => Number(month.slice(5))).join(', ')}`)
}

interface MissingNoteProps {
  list: Localities['misplaced']
  shown: number // accidents on the map
  recorded: number // accidents in the source file
  className: string
}

/** Why some accidents aren't on the map: no location in the source file, or a wrong one. Lists the wrong ones. */
export function MissingNote({ list, shown, recorded, className }: MissingNoteProps) {
  const misplaced = list.reduce((sum, [, , months]) => sum + months.length, 0)
  return (
    <div className={`px-[14px] py-[10px] border-[1.5px] border-ig-line border-s-[5px] border-s-ig-red bg-ig-bg text-[14px] leading-[1.6] ${className}`}>
      <p className="m-0">
        <strong className="font-semibold">{formatNumber(recorded - shown)} תאונות לא מוצגות במפה:</strong>{' '}
        ל-{formatNumber(recorded - shown - misplaced)} אין מיקום בקובץ הלמ"ס, ול-{formatNumber(misplaced)} נרשם מיקום שגוי, שלא מתאים לעיר שלהן. למשל, תאונות באילת נרשמו ליד יהוד. לכן המפה מציגה {formatNumber(shown)} מתוך {formatNumber(recorded)} תאונות. בגרפים כולן נספרות.
      </p>
      <details className="mt-[4px]">
        <summary className="cursor-pointer">רשימת {formatNumber(misplaced)} התאונות עם המיקום השגוי</summary>
        <div className="max-h-[280px] overflow-auto mt-[8px]" tabIndex={0} role="region" aria-label="טבלה: תאונות עם מיקום שגוי">
          <table className="w-full text-start text-[13px]">
            <thead>
              <tr>
                {['העיר בקובץ', 'המיקום בקובץ', 'תאונות', 'שנה: חודשים'].map((title) => (
                  <th key={title} className="text-start font-semibold py-[4px] pe-[12px] ig-mobile:whitespace-nowrap">{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map(([city, near, months]) => (
                <tr key={city + near} className="align-top border-t border-ig-border">
                  <td className="py-[4px] pe-[12px]">{city}</td>
                  <td className="py-[4px] pe-[12px] ig-mobile:whitespace-nowrap">ליד {near}</td>
                  <td className="py-[4px] pe-[12px]">{months.length}</td>
                  <td className="py-[4px]">{byYear(months).map((line) => <div key={line}>{line}</div>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

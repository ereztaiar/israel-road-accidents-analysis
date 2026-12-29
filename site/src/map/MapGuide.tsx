import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { sendEvent } from '../analytics'
import { useChartTheme } from '../charts/useChartTheme'
import { voiceAvailable } from './useSpeech'

// Pictures of this map, taken by scripts/map-guide-images.mjs: guide/<step>-<wide|phone>-<light|dark>.webp
const pictures = import.meta.glob<string>('./guide/*.webp', { eager: true, query: '?url', import: 'default' })

interface Step {
  id: string
  title: string
  text: string
  /** Where a phone works differently. */
  phoneText?: string
  alt: string
}

const steps: Step[] = [
  {
    id: 'colors',
    title: 'קוראים את הצבעים',
    text: 'ירוק פירושו מעט תאונות, ואדום כהה הוא הריכוז הגבוה ביותר. הצבע לא אומר שהמקום מסוכן יותר, כי במקום עמוס יש גם יותר תאונות.',
    alt: 'מפת ישראל עם מוקדי תאונות, מירוק עד אדום.',
  },
  {
    id: 'point',
    title: 'רואים פרטים על מקום',
    text: 'הצביעו על עיר, על כביש או על שטח במפה. מספרי התאונות של אותו מקום מופיעים לצד המפה.',
    phoneText: 'לחצו על עיר, על כביש או על שטח במפה. מספרי התאונות של אותו מקום מופיעים מתחת למפה.',
    alt: 'עיר מסומנת במפה, ולידה מספרי התאונות שלה לפי חומרה.',
  },
  {
    id: 'zoom',
    title: 'מתקרבים ומתרחקים',
    text: 'לחצו על + ועל −, או החזיקו Ctrl (במק: ⌘) וגללו. ככל שמתקרבים מופיעים שמות של עוד יישובים. הכפתור "חזרה לכל הארץ" בפינת המפה מחזיר אותה להתחלה.',
    phoneText: 'לחצו על + ועל −, או השתמשו בשתי אצבעות כדי להזיז ולהגדיל. ככל שמתקרבים מופיעים שמות של עוד יישובים. הכפתור "חזרה לכל הארץ" בפינת המפה מחזיר אותה להתחלה.',
    alt: 'המפה אחרי הגדלה, עם שמות של יישובים נוספים.',
  },
  {
    id: 'filter',
    title: 'מסננים',
    text: 'לחצו על הלשונית "סינון ותצוגה" שמימין למפה (בחלון צר: הכפתור שמעליה) ובחרו חומרה, סוג מעורבים, שנה או חודש. תחת "תצוגה" אפשר לעבור למפת חום, שמראה גם מקומות שקטים, או למרחבי משטרה. מה שבחרתם מופיע בפינת המפה, ולחיצה עליו מבטלת אותו. "איפוס הכול" מבטל את הכול.',
    phoneText: 'לחצו על "סינון ותצוגה" ובחרו חומרה, סוג מעורבים, שנה או חודש. תחת "תצוגה" אפשר לעבור למפת חום, שמראה גם מקומות שקטים, או למרחבי משטרה. מה שבחרתם מופיע בפינת המפה, ולחיצה עליו מבטלת אותו. "איפוס הכול" מבטל את הכול.',
    alt: 'תיבות הסינון. התיבה "חומרה" פתוחה ונבחרו בה תאונות קטלניות.',
  },
  {
    id: 'road',
    title: 'מחפשים כביש',
    text: 'הקלידו מספר כביש בתיבה שבפינת המפה, או לחצו על כביש ברשימה "הכי הרבה תאונות". המפה מתקרבת אליו ומציגה רק את התאונות שלו.',
    alt: 'כביש 65 נבחר, והמפה מציגה רק את התאונות לאורכו.',
  },
  {
    id: 'links',
    title: 'פותחים ב-Google Maps',
    text: 'לחצו על הכפתור "Google Maps ו-Street View" שמתחת למפה, ואז על מקום במפה. ליד התאונה הקרובה ביותר ייפתחו קישורים למקום ב-Google Maps ולתמונות הרחוב. כדאי להתקרב קודם, כדי לבחור מקום מדויק. לא בכל מקום יש תמונות רחוב.',
    phoneText: 'לחצו על הכפתור "Google Maps ו-Street View" שמתחת למפה, ואז על מקום במפה. ליד התאונה הקרובה ביותר ייפתחו קישורים למפה ולתמונות הרחוב. לא בכל מקום יש תמונות.',
    alt: 'הכפתור שמתחת למפה פועל, וליד צומת פתוחים הקישורים ל-Google Maps ול-Street View.',
  },
  {
    id: 'ask',
    title: 'שואלים שאלה',
    text: `${voiceAvailable ? 'כתבו שאלה, או לחצו על המיקרופון ושאלו בקול.' : 'כתבו שאלה ולחצו על "שאלו".'} לחיצה על התיבה מציגה שאלות לדוגמה. התשובה מופיעה מתחת לשאלה, והמפה מסתננת בהתאם. הסימן ✕ מנקה את השאלה.`,
    alt: 'שאלה על התאונות בתיבת השאלות, ומתחתיה התשובה.',
  },
]

const arrowClass = 'inline-flex items-center justify-center min-w-[96px] min-h-[42px] px-[16px] ticket-small text-[15px] cursor-pointer disabled:opacity-40 disabled:cursor-default'

/** A button that opens a window with pictures: how to use the map, one step at a time. */
export function MapGuide() {
  const theme = useChartTheme()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [opened, setOpened] = useState(false) // once is enough: the pictures load only for those who open the guide
  const [index, setIndex] = useState(0)
  const step = steps[index]
  const last = steps.length - 1
  const picture = (size: 'wide' | 'phone') => pictures[`./guide/${step.id}-${size}-${theme}.webp`]

  const show = () => {
    setIndex(0)
    setOpened(true)
    dialog.current?.showModal()
    sendEvent('map_guide_open')
  }

  // The page runs from right to left, so the left arrow goes forward.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft') setIndex(Math.min(index + 1, last))
    if (event.key === 'ArrowRight') setIndex(Math.max(index - 1, 0))
  }

  return (
    <>
      <button type="button" aria-label="עזרה: איך משתמשים במפה?" className="flex-none min-[1200px]:w-[190px] inline-flex items-center justify-center gap-[7px] min-h-[46px] px-[12px] ticket-small bg-ig-line text-ig-panel text-[14px] font-semibold cursor-pointer" onClick={show}>
        <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.500" />
          <path d="M9.200 9.300a2.900 2.900 0 1 1 4.300 2.600c-.9.500-1.500 1.100-1.500 2.100M12 17.200v.1" />
        </svg>
        <span className="max-ig-mobile:hidden">איך משתמשים במפה?</span>
        <span className="ig-mobile:hidden">עזרה</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto p-0 w-[min(760px,calc((100vw-24px)/var(--size,1)))] max-h-[calc((100dvh-24px)/var(--size,1))] overscroll-contain bg-ig-panel text-ig-text border-2 border-ig-line shadow-[5px_5px_0_var(--ig-red)] backdrop:bg-[#0f1e21cc] open:drop-in"
        onKeyDown={onKeyDown}
        // The dialog itself is hit only outside its content, on the dark background.
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close() }}
      >
        {opened && (
          <div className="px-[24px] py-[18px] max-ig-mobile:px-[16px] max-ig-mobile:py-[14px]">
            <div className="flex items-center justify-between gap-[12px] mb-[12px]">
              <h3 id={titleId} className="font-poster font-normal text-[22px] leading-[1.3] m-0 max-ig-mobile:text-[19px]">איך משתמשים במפה</h3>
              <button type="button" className="flex-none w-[42px] h-[42px] -me-[10px] text-[20px] text-ig-amber-text cursor-pointer" aria-label="סגירה" onClick={() => dialog.current?.close()}>✕</button>
            </div>
            <picture>
              <source media="(width < 900px)" srcSet={picture('phone')} />
              <img key={step.id} src={picture('wide')} alt={step.alt} className="block w-full h-[min(400px,calc(46dvh/var(--size,1)))] object-contain bg-ig-bg border-[1.5px] border-ig-border" />
            </picture>
            {/* As high as the longest text, so the buttons stay in place from step to step. */}
            <div className="min-h-[112px] mt-[14px] max-ig-mobile:min-h-[168px]" aria-live="polite">
              <div className="text-[18px] font-semibold">{step.title}</div>
              <p className={`text-[15px] leading-[1.6] text-ig-body mt-[4px] mb-0 ${step.phoneText ? 'max-ig-mobile:hidden' : ''}`}>{step.text}</p>
              {step.phoneText && <p className="ig-mobile:hidden text-[15px] leading-[1.6] text-ig-body mt-[4px] mb-0">{step.phoneText}</p>}
            </div>
            <div className="flex items-center justify-between gap-[8px] mt-[10px]">
              <button type="button" className={arrowClass} disabled={index === 0} onClick={() => setIndex(index - 1)}>הקודם</button>
              <span className="text-[14px] text-ig-text-muted whitespace-nowrap">{index + 1} מתוך {steps.length}</span>
              <button
                type="button"
                autoFocus
                className={`${arrowClass} bg-ig-red text-[#fffaf0]`}
                onClick={() => (index === last ? dialog.current?.close() : setIndex(index + 1))}
              >
                {index === last ? 'סיום' : 'הבא'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}

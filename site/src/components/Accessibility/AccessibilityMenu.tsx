import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { applySettings, defaults, loadSettings, type AccessibilitySettings } from './settings'

const sizes = [
  { value: 1, label: 'רגיל' },
  { value: 1.15, label: 'גדול' },
  { value: 1.3, label: 'גדול מאוד' },
] as const

const issuesUrl = 'https://github.com/ereztaiar/israel-road-accidents-analysis/issues'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 p-0 border-0 mb-[16px]">
      <legend className="text-[16px] font-semibold p-0 mb-[6px]">{title}</legend>
      {children}
    </fieldset>
  )
}

/** The round button in the corner that opens the accessibility settings and statement. */
export function AccessibilityMenu() {
  const [settings, setSettings] = useState<AccessibilitySettings>(loadSettings)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const change = (part: Partial<AccessibilitySettings>) => setSettings({ ...settings, ...part })

  useEffect(() => applySettings(settings), [settings])

  return (
    <>
      <button
        type="button"
        aria-label="נגישות"
        title="נגישות"
        aria-haspopup="dialog"
        className="fixed z-50 bottom-[260px] end-[28px] flex items-center justify-center w-[48px] h-[48px] rounded-full border border-ig-border bg-ig-line text-ig-panel cursor-pointer shadow-[0_4px_16px_rgba(0,0,0,0.25)] max-ig-mobile:bottom-[68px] max-ig-mobile:end-[16px] max-ig-mobile:w-[44px] max-ig-mobile:h-[44px]"
        onClick={() => dialog.current?.showModal()}
      >
        <svg className="w-[26px] h-[26px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="4.500" r="1.700" fill="currentColor" stroke="none" />
          <path d="M5 8.500c4.500 1.300 9.500 1.300 14 0M12 9.500v5M12 14.500l-3 6M12 14.500l3 6" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto p-0 w-[min(520px,calc((100vw-24px)/var(--size,1)))] max-h-[calc((100dvh-24px)/var(--size,1))] overscroll-contain bg-ig-panel text-ig-text border-2 border-ig-line shadow-[5px_5px_0_var(--ig-red)] backdrop:bg-[#0f1e21cc] open:drop-in"
        // The dialog itself is hit only outside its content, on the dark background.
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close() }}
      >
        <div className="px-[24px] py-[18px] max-ig-mobile:px-[16px]">
          <div className="flex items-center justify-between gap-[12px] mb-[12px]">
            <h2 id={titleId} className="font-poster font-normal text-[22px] leading-[1.3] m-0">נגישות</h2>
            <button type="button" className="flex-none w-[42px] h-[42px] -me-[10px] text-[20px] text-ig-amber-text cursor-pointer" aria-label="סגירה" onClick={() => dialog.current?.close()}>✕</button>
          </div>
          <Group title="גודל התצוגה">
            <div className="flex flex-wrap gap-[8px]">
              {sizes.map(({ value, label }) => (
                <label key={value} className="inline-flex items-center gap-[8px] min-h-[42px] px-[12px] ticket-small text-[15px] cursor-pointer has-checked:bg-ig-line has-checked:text-ig-panel">
                  <input type="radio" name="size" checked={settings.size === value} onChange={() => change({ size: value })} />
                  {label}
                </label>
              ))}
            </div>
          </Group>
          <Group title="תצוגה ותנועה">
            {([['contrast', 'ניגודיות גבוהה'], ['still', 'עצירת אנימציות']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-[10px] min-h-[42px] text-[15px] cursor-pointer">
                <input type="checkbox" checked={settings[key]} onChange={(event) => change({ [key]: event.target.checked })} />
                {label}
              </label>
            ))}
          </Group>
          <button type="button" className="min-h-[42px] px-[16px] ticket-small text-[15px] cursor-pointer" onClick={() => setSettings(defaults)}>איפוס ההגדרות</button>

          <h3 className="text-[16px] font-semibold mt-[20px] mb-[6px] pt-[16px] border-t border-ig-border">הצהרת נגישות</h3>
          <div className="grid gap-[8px] text-[14px] leading-[1.6] text-ig-body">
            <p className="m-0">האתר תוכנן לפי הנחיות WCAG 2.2 ברמה AA. אפשר להשתמש בו במקלדת, ולכל גרף יש טבלה עם אותם מספרים.</p>
            <p className="m-0">מה עדיין לא נגיש: כדי להצביע על מקום במפה צריך עכבר או מגע. במקום זה אפשר לשאול שאלה, לחפש כביש או לבחור מהרשימות שליד המפה.</p>
            <p className="m-0">האתר נבדק בדצמבר 2026 בכלי בדיקה אוטומטי ובמקלדת. הוא עדיין לא נבדק עם קורא מסך או על ידי מומחה נגישות.</p>
            <p className="m-0">
              נתקלתם בבעיה? <a className="text-ig-mono-accent underline underline-offset-[3px]" href={issuesUrl} target="_blank" rel="noopener noreferrer">כתבו לנו ב-GitHub (נפתח בלשונית חדשה)</a>
            </p>
          </div>
        </div>
      </dialog>
    </>
  )
}

import { useEffect, useState } from 'react'
import { analyticsAvailable, readConsent, saveConsent, startAnalytics, stopAnalytics, type Consent } from '../analytics'

const buttonClass = 'px-[16px] py-[6px] ticket-small text-[15px] cursor-pointer bg-ig-panel hover:bg-ig-bg'

/** Asks once before counting visits. The footer link opens it again, to change the answer. */
export function ConsentNotice() {
  const [open, setOpen] = useState(() => readConsent() === null)

  useEffect(startAnalytics, [])

  if (!analyticsAvailable) return null

  const answer = (consent: Consent) => {
    saveConsent(consent)
    setOpen(false)
    if (consent === 'granted') startAnalytics()
    else stopAnalytics()
  }

  return (
    <>
      <button type="button" className="block mt-[14px] text-[15px] text-ig-mono-accent underline cursor-pointer" onClick={() => setOpen(true)}>
        הגדרות עוגיות
      </button>
      <p className="mt-[6px] mb-0 text-[13px] text-ig-text-muted">השימוש באתר, כמו כניסות וסינון המפה, נמדד עם Google Analytics ורק אחרי הסכמה. תוכן השאלות לא נשלח ל-Google Analytics.</p>
      {open && (
        <section
          aria-label="עוגיות"
          className="fixed z-40 bottom-[24px] start-[24px] w-[380px] bg-ig-panel text-ig-text ticket px-[20px] py-[16px] drop-in max-ig-mobile:bottom-[72px] max-ig-mobile:start-[16px] max-ig-mobile:w-[calc(100%-32px)]"
        >
          <p className="text-[15px] leading-[1.55] m-0">
            האתר מבקש להשתמש בעוגיות כדי למדוד את השימוש בו ולשפר אותו. אפשר לשנות את הבחירה בכל עת בתחתית העמוד.
          </p>
          <div className="flex gap-[10px] mt-[12px]">
            <button type="button" className={buttonClass} onClick={() => answer('granted')}>מסכים</button>
            <button type="button" className={buttonClass} onClick={() => answer('denied')}>לא מסכים</button>
          </div>
        </section>
      )}
    </>
  )
}

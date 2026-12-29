import { useState, type FormEvent } from 'react'
import { sendEvent } from '../analytics'
import { formatNumber } from '../charts/ChartCard'
import type { AccidentFile, Localities } from './accidents'
import { countAnswer, months, parseQuestion, type Answer, type Question } from './ask'
import { useSpeech, voiceAvailable } from './useSpeech'

const examples = ['באיזה כביש יש הכי הרבה תאונות קטלניות?', 'כמה הולכי רגל נפגעו בחיפה ב-2024?', 'באיזה מחוז משטרתי יש הכי הרבה תאונות?']
const severityNames = { accidents: 'תאונות', fatal: 'תאונות קטלניות', severe: 'תאונות קשות', light: 'תאונות קלות' }
const help = 'אפשר לשאול על תאונות לפי חומרה, הולכי רגל, שנה, חודש, כביש, עיר, מרחב ומחוז משטרתי. למשל: "כמה תאונות קטלניות היו בכביש 90 ב-2023?"'

interface AskBoxProps {
  file: AccidentFile | null
  localities: Localities | null
  /** Shows the question on the map too. */
  onAnswer: (question: Question) => void
  /** Undoes that. */
  onClear: () => void
}

type Reply = { question: Question; answer: Answer } | { error: string }

/** What the question was understood as, so a misunderstanding is easy to see. */
function describe(question: Question) {
  return [
    severityNames[question.severity],
    question.who === 'pedestrian' && 'הולכי רגל',
    question.who === 'vehicle' && 'רכבים בלבד',
    question.road !== null && `כביש ${question.road}`,
    question.place && (question.place.kind === 'city' ? question.place.name : `${question.place.name} (משטרה)`),
    question.month !== null && months[question.month - 1],
    question.year !== null && String(question.year),
  ].filter(Boolean).join(' · ')
}

function notesFor({ question }: { question: Question }, located: number) {
  const byPlace = ['road', 'junction', 'city', 'region', 'district'].includes(question.topic)
  return [
    question.severity === 'fatal' && 'הספירה היא של תאונות, לא של אנשים שנהרגו.',
    byPlace && 'זה מספר התאונות, לא רמת הסיכון: הוא אינו מותאם לתנועה או לאוכלוסייה.',
    question.topic === 'junction' && 'לרוב הצמתים בערים אין שם בנתונים. המספרים על המפה הם לפי הסדר ברשימה שלידה.',
    (question.topic === 'road' || question.road !== null) && 'מספר כביש נרשם רק בתאונות מחוץ לערים.',
    `נספרו רק ${formatNumber(located)} התאונות שמיקומן נרשם, ולכן המספר עשוי להיות נמוך מעט מזה שבגרפים.`,
  ].filter(Boolean) as string[]
}

export function AskBox({ file, localities, onAnswer, onClear }: AskBoxProps) {
  const [text, setText] = useState('')
  const [reply, setReply] = useState<Reply | null>(null)
  const ready = file !== null && localities !== null

  const ask = (asked: string, input_method: 'typed' | 'voice' | 'example') => {
    if (!file || !localities || !asked.trim()) return
    const question = parseQuestion(asked, localities, file.regions)
    if (!question) {
      sendEvent('question_asked', { input_method, result: 'not_understood' })
      return setReply({ error: `לא הבנתי את השאלה. ${help}` })
    }
    if (question.year !== null && (question.year < file.firstYear || question.year > file.lastYear)) {
      sendEvent('question_asked', { input_method, result: 'year_not_in_data' })
      return setReply({ error: `יש נתונים רק לשנים ${file.firstYear}–${file.lastYear}.` })
    }
    sendEvent('question_asked', { input_method, result: 'answered' })
    setReply({ question, answer: countAnswer(file, localities, question) })
    onAnswer(question)
  }

  const speech = useSpeech(
    (heard, final) => {
      setText(heard)
      if (final) ask(heard, 'voice')
    },
    (error) => setReply({ error }),
  )

  const clear = () => {
    speech.cancel()
    setText('')
    // Without an answer the map wasn't changed by a question.
    if (reply && 'question' in reply) onClear()
    setReply(null)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    speech.cancel()
    ask(text, 'typed')
  }

  return (
    <section aria-label="שאלות על הנתונים" className="mb-[16px]">
      <form onSubmit={submit} className="flex flex-wrap gap-[8px]">
        <div className="relative flex-1 min-w-0 max-ig-mobile:basis-full">
          <input
            type="text"
            className="w-full ticket-small bg-ig-panel text-ig-text text-[16px] ps-[14px] pe-[46px] py-[9px]"
            placeholder={speech.listening ? 'מקשיב…' : 'שאלו את הנתונים'}
            aria-label="שאלה על התאונות"
            maxLength={200}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {(text || reply) && (
            <button type="button" className="absolute end-[4px] inset-y-0 w-[40px] text-[17px] text-ig-amber-text cursor-pointer" aria-label="ניקוי השאלה" title="ניקוי השאלה" onClick={clear}>✕</button>
          )}
        </div>
        {voiceAvailable && (
          <button
            type="button"
            className={`flex-none w-[46px] min-h-[42px] grid place-items-center ticket-small cursor-pointer disabled:opacity-60 ${speech.listening ? 'bg-ig-red text-[#fffaf0] animate-pulse motion-reduce:animate-none' : 'bg-ig-panel text-ig-text'}`}
            aria-label={speech.listening ? 'סיום ההקלטה' : 'שאלה בקול'}
            title={speech.listening ? 'סיום ההקלטה' : 'שאלה בקול'}
            aria-pressed={speech.listening}
            disabled={!ready}
            onClick={speech.toggle}
          >
            <svg className="w-[20px] h-[20px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2.500a3 3 0 0 1 3 3V11a3 3 0 0 1-6 0V5.500a3 3 0 0 1 3-3zM5.500 10.500V11a6.500 6.500 0 0 0 13 0v-.5M12 17.500v4M8.500 21.500h7" />
            </svg>
          </button>
        )}
        <button type="submit" disabled={!ready} className="ticket-small bg-ig-red text-[#fffaf0] text-[16px] px-[20px] min-h-[42px] max-ig-mobile:flex-1 cursor-pointer disabled:opacity-60">שאלו</button>
      </form>
      <div className="flex flex-wrap gap-x-[16px] gap-y-[4px] mt-[8px] text-[14px]">
        {examples.map((example, index) => (
          <button key={example} type="button" className={`text-ig-mono-accent underline cursor-pointer text-start ${index > 0 ? 'max-ig-mobile:hidden' : ''}`} onClick={() => { setText(example); ask(example, 'example') }}>
            {example}
          </button>
        ))}
      </div>
      {voiceAvailable && <p className="mt-[6px] mb-0 text-[13px] text-ig-text-muted">בשאלה בקול, הדפדפן עשוי לשלוח את ההקלטה לשירות זיהוי הדיבור שלו.</p>}
      <div aria-live="polite">
        {reply && (
          <div className="mt-[12px] px-[16px] py-[12px] bg-ig-bg border-s-[4px] border-ig-red text-[15px] leading-[1.6] drop-in">
            {'error' in reply ? reply.error : (
              <>
                {/* First, because the number doesn't answer the whole question. */}
                {reply.question.ignored.length > 0 && (
                  <div className="font-semibold text-ig-amber-text">התשובה לא מתחשבת ב: {reply.question.ignored.join(', ')}</div>
                )}
                <div className="text-[14px] text-ig-text-muted">{describe(reply.question)}</div>
                {reply.question.topic === 'count' || reply.answer.top.length === 0 ? (
                  <div className="font-poster text-[28px] leading-[1.35] text-ig-line">{formatNumber(reply.answer.total)}</div>
                ) : (
                  <>
                    <div className="font-poster text-[24px] leading-[1.35] text-ig-line">
                      {reply.answer.top[0].name}: {formatNumber(reply.answer.top[0].count)}
                    </div>
                    {reply.answer.top.length > 1 && <div>אחר כך: {reply.answer.top.slice(1).map(({ name, count }) => `${name} (${formatNumber(count)})`).join(', ')}</div>}
                  </>
                )}
                {notesFor(reply, file?.month.length ?? 0).map((note) => <div key={note} className="text-[14px] text-ig-text-muted">{note}</div>)}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

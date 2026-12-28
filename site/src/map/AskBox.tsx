import { useRef, useState, type FormEvent } from 'react'
import { formatNumber } from '../charts/ChartCard'
import type { AccidentFile } from './accidents'
import { countAnswer, months, parseQuestion, type Answer, type Localities, type Question } from './ask'

const examples = ['באיזה כביש יש הכי הרבה תאונות קטלניות?', 'כמה הולכי רגל נפגעו בחיפה ב-2024?', 'באיזה חודש יש הכי הרבה תאונות?']
const severityNames = { accidents: 'תאונות', fatal: 'תאונות קטלניות', severe: 'תאונות קשות', light: 'תאונות קלות' }
const help = 'אפשר לשאול על תאונות לפי חומרה, הולכי רגל, שנה, חודש, כביש ועיר. למשל: "כמה תאונות קטלניות היו בכביש 90 ב-2023?"'

interface AskBoxProps {
  file: AccidentFile | null
  /** Shows the question on the map too. */
  onAnswer: (question: Question, city: string | null) => void
}

type Reply = { question: Question; city: string | null; answer: Answer } | { error: string }

/** What the question was understood as, so a misunderstanding is easy to see. */
function describe(question: Question, city: string | null) {
  return [
    severityNames[question.severity],
    question.who === 'pedestrian' && 'הולכי רגל',
    question.who === 'vehicle' && 'רכבים בלבד',
    question.road !== null && `כביש ${question.road}`,
    city,
    question.month !== null && months[question.month - 1],
    question.year !== null && String(question.year),
  ].filter(Boolean).join(' · ')
}

function notesFor({ question }: { question: Question }) {
  const byPlace = ['road', 'junction', 'city', 'region'].includes(question.topic)
  return [
    question.severity === 'fatal' && 'הספירה היא של תאונות, לא של אנשים שנהרגו.',
    byPlace && 'זה מספר התאונות, לא רמת הסיכון: הוא אינו מותאם לתנועה או לאוכלוסייה.',
    (question.topic === 'road' || question.road !== null) && 'מספר כביש נרשם רק בתאונות מחוץ לערים.',
  ].filter(Boolean) as string[]
}

export function AskBox({ file, onAnswer }: AskBoxProps) {
  const [text, setText] = useState('')
  const [reply, setReply] = useState<Reply | null>(null)
  const localities = useRef<Promise<Localities> | null>(null)

  const ask = async (asked: string) => {
    if (!file || !asked.trim()) return
    // Loaded with the first question, because most visitors don't need it.
    localities.current ??= fetch(`${import.meta.env.BASE_URL}map_localities.json`).then((response) => {
      if (!response.ok) throw new Error(String(response.status))
      return response.json()
    })
    let places: Localities
    try {
      places = await localities.current
    } catch {
      localities.current = null
      setReply({ error: 'הנתונים לא נטענו. נסו שוב.' })
      return
    }
    const question = parseQuestion(asked, places)
    if (!question) return setReply({ error: `לא הבנתי את השאלה. ${help}` })
    if (question.year !== null && (question.year < file.firstYear || question.year > file.lastYear)) {
      return setReply({ error: `יש נתונים רק לשנים ${file.firstYear}–${file.lastYear}.` })
    }
    const city = question.city === null ? null : places.names[question.city]
    setReply({ question, city, answer: countAnswer(file, places, question) })
    onAnswer(question, city)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    ask(text)
  }

  return (
    <section aria-label="שאלות על הנתונים" className="mb-[16px]">
      <form onSubmit={submit} className="flex gap-[8px]">
        <input
          type="text"
          className="flex-1 min-w-0 ticket-small bg-ig-panel text-ig-text text-[16px] px-[14px] py-[9px]"
          placeholder="שאלו את הנתונים"
          aria-label="שאלה על התאונות"
          maxLength={200}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" disabled={!file} className="ticket-small bg-ig-red text-[#fffaf0] text-[16px] px-[20px] cursor-pointer disabled:opacity-60">שאלו</button>
      </form>
      <div className="flex flex-wrap gap-x-[16px] gap-y-[4px] mt-[8px] text-[14px]">
        {examples.map((example) => (
          <button key={example} type="button" className="text-ig-mono-accent underline cursor-pointer text-start" onClick={() => { setText(example); ask(example) }}>
            {example}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {reply && (
          <div className="mt-[12px] px-[16px] py-[12px] bg-ig-bg border-s-[4px] border-ig-red text-[15px] leading-[1.6] drop-in">
            {'error' in reply ? reply.error : (
              <>
                {/* First, because the number doesn't answer the whole question. */}
                {reply.question.ignored.length > 0 && (
                  <div className="font-semibold text-ig-amber-text">התשובה לא מתחשבת ב: {reply.question.ignored.join(', ')}</div>
                )}
                <div className="text-[14px] text-ig-text-muted">{describe(reply.question, reply.city)}</div>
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
                {notesFor(reply).map((note) => <div key={note} className="text-[14px] text-ig-text-muted">{note}</div>)}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

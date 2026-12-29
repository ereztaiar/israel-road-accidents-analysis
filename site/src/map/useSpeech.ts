import { useEffect, useRef, useState } from 'react'

// Only the parts used here. TypeScript doesn't know the prefixed name that Chrome and Safari use.
interface Recognition {
  lang: string
  interimResults: boolean
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
  start: () => void
  stop: () => void
  abort: () => void
}
type Browser = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }

const errors: Record<string, string> = {
  'not-allowed': 'אין גישה למיקרופון. אפשר לאשר אותה בהגדרות האתר בדפדפן.',
  'audio-capture': 'לא נמצא מיקרופון.',
  'no-speech': 'לא שמעתי שאלה. נסו שוב.',
  'language-not-supported': 'הדפדפן הזה לא מזהה דיבור בעברית.',
}

const { SpeechRecognition, webkitSpeechRecognition } = window as Browser
const Recognizer = SpeechRecognition ?? webkitSpeechRecognition

/** False where the browser has no speech service, such as Firefox. */
export const voiceAvailable = Boolean(Recognizer)

// A phone that doesn't let the browser use the microphone can look as if it listens, without any error.
const quietAfter = 8000
const quietHint = 'לא נקלט דיבור. אם דיברתם, בדקו שלדפדפן יש הרשאה למיקרופון. בטלפון: הגדרות, אפליקציות, הדפדפן, הרשאות, מיקרופון.'

/** Speech to text in Hebrew, with the browser's own service. */
export function useSpeech(onText: (text: string, final: boolean) => void, onError: (message: string) => void) {
  const running = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const latest = useRef({ onText, onError })
  latest.current = { onText, onError }

  useEffect(() => () => running.current?.abort(), [])

  const toggle = () => {
    if (!Recognizer) return
    if (running.current) return running.current.stop()
    if (!window.isSecureContext) return latest.current.onError('שאלה בקול עובדת רק בכתובת מאובטחת (https). כאן אפשר להקליד את השאלה.')
    const recognition = new Recognizer()
    recognition.lang = 'he-IL'
    recognition.interimResults = true
    const quiet = setTimeout(() => latest.current.onError(quietHint), quietAfter)
    recognition.onresult = ({ results }) => {
      clearTimeout(quiet)
      const parts = Array.from(results)
      latest.current.onText(parts.map((part) => part[0].transcript).join(' ').trim(), parts.every((part) => part.isFinal))
    }
    recognition.onerror = ({ error }) => {
      clearTimeout(quiet)
      if (error !== 'aborted') latest.current.onError(errors[error] ?? 'זיהוי הדיבור לא עבד. אפשר להקליד את השאלה.')
    }
    recognition.onend = () => {
      clearTimeout(quiet)
      running.current = null
      setListening(false)
    }
    running.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      clearTimeout(quiet)
      running.current = null
      latest.current.onError('זיהוי הדיבור לא עבד. אפשר להקליד את השאלה.')
    }
  }

  const cancel = () => running.current?.abort()
  return { listening, toggle, cancel }
}

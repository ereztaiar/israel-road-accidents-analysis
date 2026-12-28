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

/** Speech to text in Hebrew, with the browser's own service. `supported` is false where there is none, such as Firefox. */
export function useSpeech(onText: (text: string, final: boolean) => void, onError: (message: string) => void) {
  const { SpeechRecognition, webkitSpeechRecognition } = window as Browser
  const Recognizer = SpeechRecognition ?? webkitSpeechRecognition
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
    recognition.onresult = ({ results }) => {
      const parts = Array.from(results)
      latest.current.onText(parts.map((part) => part[0].transcript).join(' ').trim(), parts.every((part) => part.isFinal))
    }
    recognition.onerror = ({ error }) => {
      if (error !== 'aborted') latest.current.onError(errors[error] ?? 'זיהוי הדיבור לא עבד. אפשר להקליד את השאלה.')
    }
    recognition.onend = () => {
      running.current = null
      setListening(false)
    }
    running.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      running.current = null
      latest.current.onError('זיהוי הדיבור לא עבד. אפשר להקליד את השאלה.')
    }
  }

  const cancel = () => running.current?.abort()
  return { supported: Boolean(Recognizer), listening, toggle, cancel }
}

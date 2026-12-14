import { useEffect, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import type { Answer, Question } from './api'

type Recognition = {
  lang: string
  start: () => void
  abort: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}

const speechWindow = window as Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}
const Speech = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[.!?¿¡]/g, '').trim()

function matchAnswer(question: Question, transcript: string): Answer | undefined {
  const value = normalize(transcript)
  if (value === 'no se') return null
  if (question.type === 'enum') return question.options.find(option => normalize(option.label) === value)?.value
  if (question.type === 'boolean') return value === 'si' ? 'true' : value === 'no' ? 'false' : undefined
  if (question.type === 'integer') {
    const number = Number(value)
    return /^-?\d+$/.test(value) && Number.isSafeInteger(number) ? number : undefined
  }
  return transcript.trim().slice(0, 120) || undefined
}

export function VoiceAnswer({ question, onAnswer }: { question: Question; onAnswer: (answer: Answer) => void }) {
  const recognition = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => () => {
    const instance = recognition.current
    if (!instance) return
    instance.onresult = instance.onerror = instance.onend = null
    instance.abort()
  }, [])
  if (!Speech) return null
  const Recognizer = Speech

  function start() {
    if (recognition.current) return
    const instance = new Recognizer()
    recognition.current = instance
    instance.lang = 'es-PE'
    instance.onresult = event => {
      const answer = matchAnswer(question, event.results[0]?.[0]?.transcript ?? '')
      if (answer === undefined) setMessage('No reconocimos una respuesta válida. Puedes ingresarla en el campo.')
      else {
        onAnswer(answer)
        setMessage('Respuesta ingresada. Revísala antes de continuar.')
      }
    }
    instance.onerror = () => setMessage('El navegador no pudo reconocer tu voz. Puedes usar el campo de respuesta.')
    instance.onend = () => {
      recognition.current = null
      setListening(false)
      setMessage(previous => previous === 'Escuchando…' ? 'No se registró una respuesta. Puedes usar el campo.' : previous)
    }
    try {
      instance.start()
      setListening(true)
      setMessage('Escuchando…')
    } catch {
      recognition.current = null
      setMessage('El micrófono no está disponible. Puedes usar el campo de respuesta.')
    }
  }

  return <div className="space-y-1">
    <button type="button" className="action" disabled={listening} onClick={start} aria-describedby={`voice-help-${question.id}`}><Mic aria-hidden /> Dictar respuesta</button>
    <p id={`voice-help-${question.id}`} className="text-xs text-muted">Tu navegador puede procesar el audio en línea. Evita dictar datos personales.{question.type === 'enum' && ' Di el texto de una de las opciones.'}</p>
    <p className="text-sm text-muted" role="status">{message}</p>
  </div>
}

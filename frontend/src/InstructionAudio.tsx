import { useEffect, useId, useRef, useState } from 'react'
import { Headphones, Pause, Play, Square } from 'lucide-react'
import { api, sessionPath, type Requirement } from './api'

type Playback = 'idle' | 'loading' | 'ready' | 'playing' | 'paused' | 'ended' | 'error'
const playbackMessage: Record<Playback, string> = {
  idle: '', loading: 'Preparando la lectura…', ready: 'Audio listo. Pulsa reproducir para escucharlo.',
  playing: 'Reproduciendo.', paused: 'Lectura en pausa.', ended: 'Lectura finalizada.',
  error: 'No pudimos reproducir la lectura. Puedes volver a intentarlo o seguir con el texto.',
}

export function InstructionAudio({ id, token, item }: { id: string; token: string; item: Requirement }) {
  const [audio, setAudio] = useState('')
  const [browserVoice, setBrowserVoice] = useState(false)
  const [state, setState] = useState<Playback>('idle')
  const nativeAudio = useRef<HTMLAudioElement>(null)
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const mounted = useRef(true)
  const rateId = useId()

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (utterance.current) {
        utterance.current = null
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  useEffect(() => {
    const player = nativeAudio.current
    return () => player?.pause()
  }, [audio])

  function stopBrowserVoice() {
    utterance.current = null
    window.speechSynthesis.cancel()
    setState('ended')
  }

  async function listen() {
    setState('loading')
    setAudio('')
    setBrowserVoice(false)
    try {
      const result = await api<{ audio_url?: string }>(sessionPath(id) + '/audio', 'POST', { requirement_id: item.id }, token)
      if (!mounted.current) return
      if (result.audio_url) {
        setAudio(result.audio_url)
        setState('ready')
      } else if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
        window.speechSynthesis.cancel()
        const speech = new SpeechSynthesisUtterance([item.simple_instruction, ...(item.steps ?? [])].join(' '))
        utterance.current = speech
        speech.lang = 'es-PE'
        const update = (next: Playback) => { if (utterance.current === speech) setState(next) }
        speech.onstart = () => update('playing')
        speech.onpause = () => update('paused')
        speech.onresume = () => update('playing')
        speech.onend = () => { update('ended'); if (utterance.current === speech) utterance.current = null }
        speech.onerror = () => { update('error'); if (utterance.current === speech) utterance.current = null }
        setBrowserVoice(true)
        window.speechSynthesis.speak(speech)
      } else setState('error')
    } catch {
      if (mounted.current) setState('error')
    }
  }

  const usingBrowserVoice = browserVoice && (state === 'playing' || state === 'paused' || state === 'loading')
  const playable = Boolean(audio) && state !== 'error'
  const labels = state === 'loading' ? { Icon: Headphones, text: 'Preparando audio…' }
    : state === 'error' ? { Icon: Headphones, text: 'Reintentar audio' }
      : state === 'playing' ? { Icon: Pause, text: 'Pausar lectura' }
        : state === 'paused' ? { Icon: Play, text: 'Reanudar lectura' }
          : playable ? { Icon: Play, text: 'Reproducir audio' }
            : { Icon: Headphones, text: 'Escuchar instrucción' }

  async function togglePlayback() {
    if (state === 'loading') return
    if (usingBrowserVoice) {
      if (state === 'paused') window.speechSynthesis.resume()
      else window.speechSynthesis.pause()
    } else if (playable && nativeAudio.current) {
      try {
        if (nativeAudio.current.paused) await nativeAudio.current.play()
        else nativeAudio.current.pause()
      } catch { if (mounted.current) setState('error') }
    } else await listen()
  }

  return <div className="guided-audio">
    <button type="button" className="action" onClick={() => void togglePlayback()} aria-disabled={state === 'loading'}><labels.Icon aria-hidden />{labels.text}</button>
    {audio && <div className="w-full min-w-0 space-y-2">
      <p className="text-sm font-semibold">Audio de la plataforma</p>
      <div className="flex flex-wrap items-center gap-3">
        <audio ref={nativeAudio} className="w-full min-w-0 flex-[1_1_13rem]" controls preload="none" src={audio} aria-label="Instrucción en audio"
        onPlaying={() => setState('playing')}
        onWaiting={() => setState(previous => previous === 'error' ? previous : 'loading')}
        onPause={event => { if (!event.currentTarget.ended) setState(previous => previous === 'error' || previous === 'ready' ? previous : 'paused') }}
        onEnded={() => setState('ended')} onError={() => setState('error')} />
        <div className="ms-auto flex shrink-0 items-center gap-2"><label className="text-sm font-semibold" htmlFor={rateId}>Velocidad</label><select id={rateId} className="min-h-11 rounded-lg border border-line bg-paper px-2 text-sm" defaultValue="1" onChange={event => { if (nativeAudio.current) nativeAudio.current.playbackRate = Number(event.target.value) }}><option value="0.75">0,75×</option><option value="1">1×</option><option value="1.25">1,25×</option><option value="1.5">1,5×</option></select></div>
      </div>
    </div>}
    {browserVoice && <p className="text-sm font-semibold">Lectura del navegador · modo local</p>}
    {usingBrowserVoice && <button type="button" className="action" onClick={stopBrowserVoice}><Square aria-hidden /> Detener lectura</button>}
    <p className="text-sm text-muted" role="status">{playbackMessage[state]}</p>
  </div>
}

import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, CheckCircle2, CircleHelp, GraduationCap, Headphones } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError, pathFor, sessionPath, sourceURL, type Answer, type Evidence, type Procedure, type Requirement, type Session, type Summary } from './api'
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const accessKey = 'postula.session'
const answerSchema = z.object({ answers: z.record(z.string(), z.union([z.string(), z.number().int(), z.boolean(), z.null()])) })
const labels = { APPLICABLE: 'Aplica a tu perfil', NOT_APPLICABLE: 'No aplica a tu perfil', UNDETERMINED: 'Por determinar', NEEDS_REVIEW: 'Revisa las bases' }

function access(): { id: string; token: string } | null {
  try { return JSON.parse(localStorage.getItem(accessKey) || 'null') } catch { return null }
}
function errorText(error: unknown) { return error instanceof Error ? error.message : 'Intenta nuevamente.' }
function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div role="alert" className="notice">{errorText(error)} {retry && <button onClick={retry}>Reintentar</button>}</div>
}
function Shell() {
  const location = useLocation()
  const main = useRef<HTMLElement>(null)
  const [size, setSize] = useState(localStorage.getItem('postula.size') === 'large')
  const [contrast, setContrast] = useState(localStorage.getItem('postula.contrast') === 'on')
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<{ mode: string }>('/health') })
  useEffect(() => { main.current?.focus() }, [location.pathname])
  useEffect(() => {
    document.documentElement.classList.toggle('large', size)
    document.documentElement.classList.toggle('contrast', contrast)
    localStorage.setItem('postula.size', size ? 'large' : 'normal')
    localStorage.setItem('postula.contrast', contrast ? 'on' : 'off')
  }, [size, contrast])
  return <>
    <a className="skip" href="#contenido">Saltar al contenido</a>
    <header><div className="bar">
      <Link className="brand" to="/"><GraduationCap aria-hidden /> PostulaSinBarreras</Link>
      <nav aria-label="Navegación principal"><Link to="/convocatorias">Convocatorias</Link><Link to="/privacidad">Privacidad</Link></nav>
      <div className="tools"><button aria-pressed={size} onClick={() => setSize(!size)}>Texto grande</button><button aria-pressed={contrast} onClick={() => setContrast(!contrast)}>Alto contraste</button></div>
    </div></header>
    <main id="contenido" tabIndex={-1} ref={main}>
      {health.data?.mode === 'local' && <p className="notice">Modo local · Convocatoria ficticia y extracción de ejemplo. AWS no está activo.</p>}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/convocatorias" element={<Catalog />} />
        <Route path="/convocatorias/:id/:version" element={<Details />} />
        <Route path="/postulacion/:id/:screen" element={<Guided />} />
        <Route path="/postulacion/:id/paso/:rid" element={<Guided />} />
        <Route path="/privacidad" element={<Privacy />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
    <footer>PostulaSinBarreras <span>·</span> Orientación para preparar tu postulación.</footer>
  </>
}
function Home() {
  const stored = access()
  return <>
    <section className="hero">
      <div><p className="eyebrow">Oportunidades educativas</p><h1>Prepara tu postulación, paso a paso.</h1>
        <p>Entiende las bases, descubre qué requisitos corresponden a tu situación y guarda tu avance en una sola ruta.</p>
        <div className="actions"><Link className="primary" to="/convocatorias">Ver convocatorias <ArrowRight aria-hidden size={20} /></Link>
          {stored && <Link className="secondary" to={'/postulacion/' + stored.id + '/ruta'}>Continuar mi postulación</Link>}</div>
      </div>
      <div className="hero-art" aria-hidden="true"><GraduationCap size={94} strokeWidth={1.25} /><span /><span /><span /></div>
    </section>
    <section className="grid" aria-label="Qué puedes hacer">
      <article><BookOpen aria-hidden /><h2>Consulta las bases</h2><p>Abre la página original de cada requisito y contrasta la orientación con su fuente.</p></article>
      <article><CircleHelp aria-hidden /><h2>Encuentra tu ruta</h2><p>Responde preguntas breves para ver qué pasos corresponden a tu situación.</p></article>
      <article><CheckCircle2 aria-hidden /><h2>Guarda tu avance</h2><p>Marca lo que ya preparaste y retoma tu lista desde este navegador.</p></article>
    </section>
  </>
}
function Catalog() {
  const [cursor, setCursor] = useState<string>()
  const query = useQuery({ queryKey: ['catalog', cursor], queryFn: () => api<{ items: Summary[]; next_cursor: string | null }>('/procedures' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')) })
  return <><h1>Convocatorias</h1>
    {query.isPending ? <p role="status">Cargando convocatorias…</p> : query.isError ? <ErrorBox error={query.error} retry={() => void query.refetch()} /> :
      <><div className="grid">{query.data.items.map(item => <article key={item.procedure_id + item.version}><p className="eyebrow">{item.institution || 'Institución por confirmar'}</p><h2>{item.title}</h2><p>{item.description}</p><Link to={'/convocatorias/' + item.procedure_id + '/' + item.version}>Ver convocatoria <ArrowRight size={16} aria-hidden /></Link></article>)}</div>
        {!query.data.items.length && <p>No hay convocatorias publicadas.</p>}
        {cursor && <button onClick={() => setCursor(undefined)}>Primera página</button>}
        {query.data.next_cursor && <button onClick={() => setCursor(query.data.next_cursor!)}>Siguiente página</button>}</>}
  </>
}
function Source({ path, references = [] }: { path: string; references?: Evidence[] }) {
  const [opening, setOpening] = useState(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<unknown>()
  async function load() {
    setOpening(true); setError(undefined)
    try { setUrl((await api<{ url: string }>(path + '/source')).url) }
    catch (err) { setError(err) }
    finally { setOpening(false) }
  }
  return <div className="source">
    {references.map(({ page, excerpt }) => <blockquote key={page + excerpt}><p>{excerpt}</p><cite>PDF original, página {page}</cite></blockquote>)}
    <button onClick={load} disabled={opening}>{opening ? 'Preparando enlace…' : url ? 'Renovar enlace a las bases' : 'Consultar bases originales'}</button>
    {url && <ul aria-live="polite">{(references.length ? [...new Set(references.map(item => item.page))] : [undefined]).map(page => <li key={page ?? 'pdf'}><a href={sourceURL(url, page)} target="_blank" rel="noreferrer">{page ? 'Abrir página ' + page : 'Abrir PDF'} (nueva pestaña)</a></li>)}</ul>}
    {error != null && <ErrorBox error={error} />}
  </div>
}
function Details() {
  const { id = '', version = '' } = useParams()
  const path = pathFor(id, version)
  const navigate = useNavigate()
  const query = useQuery({ queryKey: [path], queryFn: () => api<Procedure>(path) })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  async function start() {
    setBusy(true); setError(undefined)
    try {
      const previous = access()
      const session = await api<Session & { token: string }>('/sessions', 'POST', { procedure_id: id, version })
      if (previous?.id && previous.token) {
        try { await api(sessionPath(previous.id), 'DELETE', undefined, previous.token) }
        catch (err) {
          if (!(err instanceof ApiError && err.status === 404)) {
            await api(sessionPath(session.session_id), 'DELETE', undefined, session.token).catch(() => undefined)
            throw err
          }
        }
      }
      localStorage.setItem(accessKey, JSON.stringify({ id: session.session_id, token: session.token }))
      navigate('/postulacion/' + session.session_id + '/perfil')
    } catch (err) { setError(err) }
    finally { setBusy(false) }
  }
  if (query.isPending) return <p role="status">Cargando las bases…</p>
  if (query.isError) return <ErrorBox error={query.error} retry={() => void query.refetch()} />
  const item = query.data
  return <section className="panel"><p className="eyebrow">{item.institution || 'Institución por confirmar'}</p><h1>{item.title}</h1><p>{item.description}</p>
    <p className="notice">{item.status === 'REVIEWED' ? 'Procedimiento revisado.' : 'Orientación generada a partir de las bases. Contrasta las instrucciones antes de postular.'}</p>
    {item.warnings.map(warning => <p className="notice" key={warning}>{warning}</p>)}
    <h2>Plazos</h2>
    {item.dates.length ? item.dates.map(date => <div key={date.label + date.literal}><p><strong>{date.label}</strong> · {date.literal}</p><Source path={path} references={date.sources} /></div>) : <><p>Consulta las bases para confirmar las fechas.</p><Source path={path} /></>}
    <div className="actions">{access() && <Link to={'/postulacion/' + access()!.id + '/ruta'}>Continuar sesión guardada</Link>}
      <button className="primary" disabled={busy} onClick={() => {
        if (!access() || window.confirm('Si comienzas otra postulación, se eliminará la sesión guardada en este navegador. ¿Continuar?')) void start()
      }}>{busy ? 'Abriendo…' : 'Iniciar postulación'}<ArrowRight aria-hidden /></button></div>
    {error != null && <ErrorBox error={error} />}
  </section>
}
function Privacy() {
  return <section className="panel"><h1>Privacidad</h1><p>Guardamos tus respuestas, el paso actual y tu avance para retomar la ruta. Evita ingresar datos personales.</p><p>Este navegador guarda un identificador de acceso. Si compartes el dispositivo, elimina la sesión desde el resumen al terminar. Las sesiones vencen automáticamente.</p><Link to="/">Volver al inicio</Link></section>
}
function Profile({ procedure, session, submit }: { procedure: Procedure; session: Session; submit: (answers: Record<string, Answer>) => Promise<void> }) {
  const form = useForm({ resolver: zodResolver(answerSchema), defaultValues: { answers: session.answers } })
  return <form className="panel" onSubmit={form.handleSubmit(({ answers }) => submit(answers))}>
    <h1>Cuéntanos tu situación</h1><p>Si tienes dudas, deja la respuesta en blanco o selecciona «No sé».</p>
    {procedure.questions.map(question => <div className="question" key={question.id}>
      <label htmlFor={question.id}>{question.label}</label>
      {question.type === 'enum' || question.type === 'boolean' ?
        <select id={question.id} defaultValue={String(session.answers[question.id] ?? '')} {...form.register('answers.' + question.id, { setValueAs: (value: string) => value === '' ? null : question.type === 'boolean' ? value === 'true' : value })}>
          <option value="">No sé</option>
          {(question.type === 'boolean' ? [{ value: 'true', label: 'Sí' }, { value: 'false', label: 'No' }] : question.options).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select> :
        <input id={question.id} type={question.type === 'integer' ? 'number' : 'text'} step={question.type === 'integer' ? 1 : undefined} maxLength={120}
          {...form.register('answers.' + question.id, { setValueAs: (value: string) => value === '' ? null : question.type === 'integer' ? Number(value) : value })} />}
      {form.formState.errors.answers?.[question.id] && <p role="alert">Revisa el formato de tu respuesta.</p>}
    </div>)}
    <button className="primary" disabled={form.formState.isSubmitting}>Ver mi ruta <ArrowRight aria-hidden /></button>
  </form>
}
function AudioPlayer({ id, token, item }: { id: string; token: string; item: Requirement }) {
  const [audio, setAudio] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel() }, [])
  async function listen() {
    setBusy(true); setNotice('')
    try {
      const result = await api<{ audio_url?: string }>(sessionPath(id) + '/audio', 'POST', { requirement_id: item.id }, token)
      if (result.audio_url) setAudio(result.audio_url)
      else if ('speechSynthesis' in window) {
        const speech = new SpeechSynthesisUtterance(item.simple_instruction)
        speech.lang = 'es-PE'
        speech.onerror = () => setNotice('El navegador no pudo reproducir la instrucción.')
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(speech)
        setNotice('Lectura del navegador · modo local.')
      } else setNotice('La lectura en voz alta no está disponible en este navegador.')
    } catch (err) { setNotice(errorText(err)) }
    finally { setBusy(false) }
  }
  return <div className="actions"><button onClick={listen} disabled={busy}><Headphones aria-hidden /> {busy ? 'Preparando audio…' : 'Escuchar instrucción'}</button>
    {audio && <audio controls preload="none" src={audio} aria-label="Instrucción en audio" />}
    {notice && <span role="status">{notice}</span>}
    {notice.startsWith('Lectura') && <button onClick={() => { window.speechSynthesis.cancel(); setNotice('') }}>Detener lectura</button>}</div>
}
function Guided() {
  const { id = '', screen, rid } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const saved = access()
  const token = saved?.id === id ? saved.token : ''
  const key = ['session', id]
  const query = useQuery({ queryKey: key, queryFn: () => api<Session>(sessionPath(id), 'GET', undefined, token), enabled: Boolean(token) })
  const session = query.data
  const procPath = session ? pathFor(session.procedure_id, session.version) : ''
  const procedure = useQuery({ queryKey: [procPath], queryFn: () => api<Procedure>(procPath), enabled: Boolean(procPath) })
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const root = '/postulacion/' + id
  useEffect(() => setError(undefined), [screen, rid])
  if (!token) return <><h1>Postulación no disponible</h1><Link to="/convocatorias">Elegir convocatoria</Link></>
  if (query.isError || procedure.isError) return <ErrorBox error={query.error || procedure.error} retry={() => { void query.refetch(); if (procPath) void procedure.refetch() }} />
  if (!session || !procedure.data) return <p role="status">Recuperando tu postulación…</p>
  const steps = session.route.filter(item => item.applicability !== 'NOT_APPLICABLE')
  const item = steps.find(step => step.id === rid)
  const stepIndex = steps.findIndex(step => step.id === rid)
  async function change(path: string, method: string, body: Record<string, unknown>, next?: string) {
    setBusy(true); setError(undefined)
    try {
      const updated = await api<Session>(sessionPath(id) + path, method, { ...body, revision: session!.revision }, token)
      queryClient.setQueryData(key, updated)
      if (next) navigate(next)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) void query.refetch()
      setError(err)
    } finally { setBusy(false) }
  }
  function go(step: string) { return change('/position', 'PATCH', { current_step: step }, root + '/paso/' + step) }
  async function remove() {
    if (!window.confirm('Se borrarán tus respuestas y tu avance. ¿Eliminar esta sesión?')) return
    setBusy(true)
    try {
      await api(sessionPath(id), 'DELETE', undefined, token)
      localStorage.removeItem(accessKey); queryClient.removeQueries({ queryKey: key }); navigate('/')
    } catch (err) { setError(err) }
    finally { setBusy(false) }
  }
  if (screen === 'perfil') return <><Link to={root + '/ruta'}>Volver a mi ruta</Link><Profile procedure={procedure.data} session={session} submit={answers => change('/answers', 'PUT', { answers }, root + '/ruta')} />{error != null && <ErrorBox error={error} />}</>
  if (rid) return item ? <section className="panel">
    <Link to={root + '/ruta'}>Volver a mi ruta</Link>
    <p className="eyebrow">Paso {stepIndex + 1} de {steps.length}</p><h1>{item.title}</h1><p>{labels[item.applicability]}{!item.mandatory && ' · Opcional'}</p>
    <h2>Instrucción orientativa</h2><p>{item.simple_instruction}</p>
    <AudioPlayer key={rid} id={id} token={token} item={item} />
    <h2>Fuente original</h2><Source key={rid} path={procPath} references={item.verification_status === 'TEXT_MATCHED' ? item.sources : []} />
    <p>Tu marca registra lo que preparaste. La institución revisará tu postulación.</p>
    <div className="actions">
      {item.applicability === 'APPLICABLE' && item.type !== 'INFORMATION' && <button className="primary" disabled={busy} onClick={() => void change('/requirements/' + rid, 'PATCH', { status: item.completion === 'COMPLETED' ? 'PENDING' : 'COMPLETED' })}>{item.completion === 'COMPLETED' ? 'Marcar pendiente' : 'Marcar como preparado'}</button>}
      {stepIndex > 0 && <button disabled={busy} onClick={() => void go(steps[stepIndex - 1].id)}>Anterior</button>}
      {stepIndex < steps.length - 1 ? <button disabled={busy} onClick={() => void go(steps[stepIndex + 1].id)}>Siguiente</button> : <Link to={root + '/resumen'}>Ver resumen</Link>}
    </div>{error != null && <ErrorBox error={error} />}
  </section> : <Navigate to={root + '/ruta'} replace />
  if (screen !== 'ruta' && screen !== 'resumen') return <Navigate to={root + '/ruta'} replace />
  const summary = screen === 'resumen'
  const progress = session.progress
  return <section className="panel"><p className="eyebrow">{procedure.data.title}</p><h1>{summary ? 'Resumen de tu postulación' : 'Mi ruta de postulación'}</h1>
    {summary && <p className="notice">Esta es una guía de preparación. Consulta las bases y envía tu solicitud mediante los canales de la institución.</p>}
    <div className="progress" aria-live="polite">
      {progress.percent === null ? <p>Sin requisitos aplicables confirmados.</p> : <><label htmlFor="advance">{progress.completed} de {progress.applicable} requisitos preparados · {progress.percent}%</label><progress id="advance" max={100} value={progress.percent} /></>}
      <p>{progress.pending} pendientes · {progress.undetermined} por determinar · {progress.needs_review} por revisar · {progress.optional} opcionales</p>
    </div>
    {!summary && session.current_step && steps.some(step => step.id === session.current_step) && <button className="primary" disabled={busy} onClick={() => navigate(root + '/paso/' + session.current_step)}>Retomar último paso</button>}
    <ul className="steps">{session.route.map(step => <li key={step.id}>
      <span><strong>{step.title}</strong><small>{labels[step.applicability]}{!step.mandatory && ' · Opcional'}{step.applicability === 'APPLICABLE' && step.completion === 'COMPLETED' && ' · Preparado'}</small></span>
      {step.applicability !== 'NOT_APPLICABLE' && <button disabled={busy} onClick={() => void go(step.id)} aria-label={'Abrir: ' + step.title}>Abrir <ArrowRight size={16} aria-hidden /></button>}</li>)}</ul>
    <div className="actions"><Link to={root + '/perfil'}>Editar respuestas</Link>{summary ? <><Link to={root + '/ruta'}>Volver a mi ruta</Link><button disabled={busy} onClick={() => void remove()}>Eliminar sesión</button></> : <Link to={root + '/resumen'}>Ver resumen</Link>}</div>
    {error != null && <ErrorBox error={error} />}
  </section>
}

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><Shell /></BrowserRouter></QueryClientProvider>)

import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, CheckCircle2, CircleAlert, CircleHelp, ClipboardList, Contrast, ExternalLink, FileText, GraduationCap, Headphones, Layers3, ListChecks, LoaderCircle, LockKeyhole, Route as RouteIcon, SlidersHorizontal, Type } from 'lucide-react'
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
  return <div role="alert" className="notice notice-error flex-wrap"><CircleAlert aria-hidden /><p className="min-w-0 flex-1 wrap-anywhere">{errorText(error)}</p>{retry && <button className="action" onClick={retry}>Reintentar</button>}</div>
}

function Loading({ children }: { children: string }) {
  return <div role="status" className="card flex min-h-52 items-center justify-center gap-3 p-5 text-center text-sm text-muted">
    <LoaderCircle aria-hidden className="size-5 shrink-0 text-accent motion-safe:animate-spin" />{children}
  </div>
}

function Status({ item }: { item: Requirement }) {
  const completed = item.applicability === 'APPLICABLE' && item.completion === 'COMPLETED'
  const uncertain = item.applicability === 'UNDETERMINED' || item.applicability === 'NEEDS_REVIEW'
  return <span className={'pill ' + (completed ? 'pill-positive' : uncertain ? 'pill-caution' : '')}>
    {completed ? <Check aria-hidden /> : uncertain ? <CircleHelp aria-hidden /> : null}
    {labels[item.applicability]}{!item.mandatory && ' · Opcional'}{completed && ' · Preparado'}
  </span>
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
    <header className="border-b border-line bg-paper"><div className="bar">
      <Link className="brand" to="/"><span className="brand-mark"><GraduationCap aria-hidden className="size-5" /></span><span>PostulaSinBarreras</span></Link>
      <nav aria-label="Navegación principal" className="order-3 flex w-full flex-wrap gap-1 border-t border-line pt-2 sm:order-none sm:w-auto sm:border-0 sm:pt-0">
        <NavLink className="nav-link" to="/" end>Inicio</NavLink>
        <NavLink className="nav-link" to="/convocatorias">Convocatorias</NavLink>
        <NavLink className="nav-link" to="/privacidad">Privacidad</NavLink>
      </nav>
      <div className="tools" aria-label="Preferencias de accesibilidad">
        <button className="action" aria-pressed={size} onClick={() => setSize(!size)}><Type aria-hidden /> Texto grande</button>
        <button className="action" aria-pressed={contrast} onClick={() => setContrast(!contrast)}><Contrast aria-hidden /> Alto contraste</button>
      </div>
    </div></header>
    <main id="contenido" className="site-frame min-h-[75vh] py-6 outline-none sm:py-9" tabIndex={-1} ref={main}>
      {health.data?.mode === 'local' && <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="pill"><span aria-hidden className="size-1.5 rounded-full bg-caution" /> Modo local</span>
        <span>Convocatoria ficticia y extracción de ejemplo. AWS está desactivado.</span>
      </div>}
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
    <footer className="border-t border-line bg-paper"><div className="site-frame flex flex-wrap items-center justify-between gap-2 py-5 text-sm text-muted"><span className="font-bold text-ink">PostulaSinBarreras</span><span>Orientación para preparar tu postulación</span></div></footer>
  </>
}
function Home() {
  const stored = access()
  const features = [
    { Icon: BookOpen, title: 'Consulta las bases', copy: 'Contrasta cada requisito con su página en el documento original.' },
    { Icon: RouteIcon, title: 'Encuentra tu ruta', copy: 'Responde preguntas breves para identificar los pasos que te corresponden.' },
    { Icon: ListChecks, title: 'Guarda tu avance', copy: 'Marca lo que preparaste y retoma tu lista en este navegador.' },
  ]
  return <>
    <section className="card grid overflow-hidden lg:grid-cols-[1.08fr_0.92fr]">
      <div className="flex min-w-0 flex-col items-start justify-center gap-5 px-5 py-10 sm:px-10 sm:py-14 xl:px-14 xl:py-20">
        <p className="eyebrow">Oportunidades educativas</p>
        <h1 className="max-w-[12ch] text-[clamp(2.35rem,5vw,4.5rem)]">Prepara tu postulación, <span className="text-accent">paso a paso.</span></h1>
        <p className="lead">Entiende las bases, identifica qué requisitos aplican a tu situación y organiza lo que tienes pendiente.</p>
        <div className="actions mt-2">
          <Link className="action primary" to="/convocatorias">Ver convocatorias <ArrowRight aria-hidden /></Link>
          {stored && <Link className="action" to={'/postulacion/' + stored.id + '/ruta'}>Continuar mi postulación</Link>}
        </div>
      </div>
      <div aria-hidden="true" className="relative hidden min-w-0 place-items-center overflow-hidden bg-[#202c75] px-8 py-10 text-[#eef0ff] sm:grid lg:px-9 xl:px-12">
        <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(#8998ef_1px,transparent_1px)] [background-size:20px_20px]" />
        <div className="relative w-full max-w-sm rounded-[1.4rem] border border-white/25 bg-[#293784] p-3 shadow-2xl">
          <div className="flex items-center gap-2 px-2 py-2 text-xs font-semibold"><Layers3 className="size-4" /> Vista previa de una ruta</div>
          <div className="space-y-3 rounded-xl bg-paper p-4 text-ink sm:p-5">
            <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-accent"><ClipboardList className="size-5" /></span><div><p className="text-xs font-semibold text-muted">Lista de preparación</p><p className="font-extrabold tracking-tight">Mi ruta de postulación</p></div></div>
            <div className="h-1.5 rounded-full bg-tint"><div className="h-full w-1/2 rounded-full bg-accent" /></div>
            {['Formulario de postulación', 'Constancia de estudios'].map((label, index) => <div key={label} className="flex items-center gap-2.5 rounded-lg border border-line p-2.5 text-sm font-semibold">
              {index === 0 ? <CheckCircle2 className="size-4 shrink-0 text-positive" /> : <FileText className="size-4 shrink-0 text-accent" />}{label}
            </div>)}
          </div>
        </div>
      </div>
    </section>
    <section className="mt-5 grid gap-3 md:grid-cols-3" aria-label="Qué puedes hacer">
      {features.map(({ Icon, title, copy }) => <article key={title} className="card flex items-start gap-4 p-5 sm:p-6">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint text-accent"><Icon aria-hidden className="size-5" /></span>
        <div className="min-w-0 space-y-1"><h2 className="text-base sm:text-base">{title}</h2><p className="text-sm text-muted">{copy}</p></div>
      </article>)}
    </section>
  </>
}
function Catalog() {
  const [cursor, setCursor] = useState<string>()
  const query = useQuery({ queryKey: ['catalog', cursor], queryFn: () => api<{ items: Summary[]; next_cursor: string | null }>('/procedures' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')) })
  return <>
    <div className="page-heading"><h1>Convocatorias</h1><p className="lead">Elige una oportunidad educativa y revisa sus bases para empezar.</p></div>
    {query.isPending ? <Loading>Cargando convocatorias…</Loading> : query.isError ? <ErrorBox error={query.error} retry={() => void query.refetch()} /> :
      <><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{query.data.items.map(item => <article key={item.procedure_id + item.version} className="card flex flex-col items-start gap-4 p-5 transition-colors hover:border-accent/40 motion-reduce:transition-none sm:p-6">
        <span className="grid size-11 place-items-center rounded-xl bg-tint text-accent"><GraduationCap aria-hidden className="size-5" /></span>
        <div className="min-w-0 space-y-1"><p className="text-xs font-semibold text-muted">{item.institution || 'Institución por confirmar'}</p><h2 className="text-2xl sm:text-2xl">{item.title}</h2></div>
        {item.description && <p className="flex-1 text-sm text-muted">{item.description}</p>}
        <Link className="action mt-auto" to={'/convocatorias/' + item.procedure_id + '/' + item.version}>Ver convocatoria <ArrowRight aria-hidden /></Link>
      </article>)}</div>
        {!query.data.items.length && <div className="card grid min-h-52 place-content-center justify-items-center gap-3 p-6 text-center"><BookOpen aria-hidden className="size-6 text-accent" /><h2>No hay convocatorias publicadas.</h2></div>}
        {(cursor || query.data.next_cursor) && <div className="actions mt-5">
          {cursor && <button className="action" onClick={() => setCursor(undefined)}><ArrowLeft aria-hidden /> Primera página</button>}
          {query.data.next_cursor && <button className="action" onClick={() => setCursor(query.data.next_cursor!)}>Siguiente página <ArrowRight aria-hidden /></button>}
        </div>}</>}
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
    <button className="action" onClick={load} disabled={opening}>{opening ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <FileText aria-hidden />}{opening ? 'Preparando enlace…' : url ? 'Renovar enlace a las bases' : 'Consultar bases originales'}</button>
    {url && <ul aria-live="polite">{(references.length ? [...new Set(references.map(item => item.page))] : [undefined]).map(page => <li key={page ?? 'pdf'}><a href={sourceURL(url, page)} target="_blank" rel="noreferrer">{page ? 'Abrir página ' + page : 'Abrir PDF'} (nueva pestaña) <ExternalLink aria-hidden className="inline size-3.5" /></a></li>)}</ul>}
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
  if (query.isPending) return <Loading>Cargando las bases…</Loading>
  if (query.isError) return <ErrorBox error={query.error} retry={() => void query.refetch()} />
  const item = query.data
  return <>
    <Link className="back-link mb-3" to="/convocatorias"><ArrowLeft aria-hidden /> Convocatorias</Link>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
      <section className="card space-y-5 p-5 sm:p-8 lg:p-10">
        <p className="eyebrow">{item.institution || 'Institución por confirmar'}</p>
        <h1>{item.title}</h1>
        {item.description && <p className="lead">{item.description}</p>}
        <p className="notice"><CircleAlert aria-hidden />{item.status === 'REVIEWED' ? 'Procedimiento revisado.' : 'Orientación generada a partir de las bases. Contrasta las instrucciones antes de postular.'}</p>
        {item.warnings.map(warning => <p className="notice" key={warning}><CircleAlert aria-hidden />{warning}</p>)}
        <div className="actions border-t border-line pt-5">
          <button className="action primary" disabled={busy} onClick={() => {
            if (!access() || window.confirm('Si comienzas otra postulación, se eliminará la sesión guardada en este navegador. ¿Continuar?')) void start()
          }}>{busy ? 'Abriendo…' : 'Iniciar postulación'}{busy ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <ArrowRight aria-hidden />}</button>
          {access() && <Link className="action" to={'/postulacion/' + access()!.id + '/ruta'}>Continuar sesión guardada</Link>}
        </div>
        {error != null && <ErrorBox error={error} />}
      </section>
      <aside className="card space-y-4 p-5 sm:p-6" aria-labelledby="plazos">
        <div className="section-title"><CalendarDays aria-hidden /><h2 id="plazos">Plazos</h2></div>
        {item.dates.length ? item.dates.map(date => <div className="space-y-2.5" key={date.label + date.literal}>
          <p className="text-sm text-muted">{date.label}<strong className="block text-lg text-ink">{date.literal}</strong></p><Source path={path} references={date.sources} />
        </div>) : <><p className="text-sm text-muted">Consulta las bases para confirmar las fechas.</p><Source path={path} /></>}
      </aside>
    </div>
  </>
}
function Privacy() {
  return <section className="panel">
    <span className="grid size-12 place-items-center rounded-xl bg-tint text-accent"><LockKeyhole aria-hidden className="size-6" /></span>
    <h1>Privacidad</h1>
    <div className="space-y-4 text-muted"><p>Guardamos tus respuestas, el paso actual y tu avance para retomar la ruta. Evita ingresar datos personales.</p>
    <p>Este navegador guarda un identificador de acceso. Si compartes el dispositivo, elimina la sesión desde el resumen al terminar. Las sesiones vencen automáticamente.</p></div>
    <Link className="action" to="/"><ArrowLeft aria-hidden /> Volver al inicio</Link>
  </section>
}
function Profile({ procedure, session, submit }: { procedure: Procedure; session: Session; submit: (answers: Record<string, Answer>) => Promise<void> }) {
  const form = useForm({ resolver: zodResolver(answerSchema), defaultValues: { answers: session.answers } })
  return <form className="panel" onSubmit={form.handleSubmit(({ answers }) => submit(answers))}>
    <div className="space-y-3"><div className="section-title"><SlidersHorizontal aria-hidden /><p className="eyebrow">Perfil de postulación</p></div><h1>Cuéntanos tu situación</h1><p className="lead">Si tienes dudas, deja la respuesta en blanco o selecciona «No sé».</p></div>
    {procedure.questions.map(question => <div className="question" key={question.id}>
      <label htmlFor={question.id}>{question.label}</label>
      {question.type === 'enum' || question.type === 'boolean' ?
        <select id={question.id} defaultValue={String(session.answers[question.id] ?? '')} {...form.register(`answers.${question.id}`, { setValueAs: (value: string) => value === '' ? null : question.type === 'boolean' ? value === 'true' : value })}>
          <option value="">No sé</option>
          {(question.type === 'boolean' ? [{ value: 'true', label: 'Sí' }, { value: 'false', label: 'No' }] : question.options).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select> :
        <input id={question.id} type={question.type === 'integer' ? 'number' : 'text'} step={question.type === 'integer' ? 1 : undefined} maxLength={120}
          {...form.register(`answers.${question.id}`, { setValueAs: (value: string) => value === '' ? null : question.type === 'integer' ? Number(value) : value })} />}
      {form.formState.errors.answers?.[question.id] && <p role="alert" className="text-sm font-semibold text-danger">Revisa el formato de tu respuesta.</p>}
    </div>)}
    <button className="action primary" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? 'Guardando…' : 'Ver mi ruta'}{form.formState.isSubmitting ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <ArrowRight aria-hidden />}</button>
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
  return <div className="actions"><button className="action" onClick={listen} disabled={busy}><Headphones aria-hidden /> {busy ? 'Preparando audio…' : 'Escuchar instrucción'}</button>
    {audio && <audio controls preload="none" src={audio} aria-label="Instrucción en audio" />}
    {notice && <span role="status" className="text-sm text-muted">{notice}</span>}
    {notice.startsWith('Lectura') && <button className="action" onClick={() => { window.speechSynthesis.cancel(); setNotice('') }}>Detener lectura</button>}</div>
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
  if (!token) return <section className="panel"><h1>Postulación no disponible</h1><Link className="action" to="/convocatorias">Elegir convocatoria <ArrowRight aria-hidden /></Link></section>
  if (query.isError || procedure.isError) return <ErrorBox error={query.error || procedure.error} retry={() => { void query.refetch(); if (procPath) void procedure.refetch() }} />
  if (!session || !procedure.data) return <Loading>Recuperando tu postulación…</Loading>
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
  if (screen === 'perfil') return <div className="mx-auto max-w-4xl space-y-3"><Link className="back-link" to={root + '/ruta'}><ArrowLeft aria-hidden /> Volver a mi ruta</Link><Profile procedure={procedure.data} session={session} submit={answers => change('/answers', 'PUT', { answers }, root + '/ruta')} />{error != null && <ErrorBox error={error} />}</div>
  if (rid) return item ? <div className="mx-auto max-w-5xl space-y-3">
    <Link className="back-link" to={root + '/ruta'}><ArrowLeft aria-hidden /> Volver a mi ruta</Link>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,21rem)]">
      <section className="card space-y-5 p-5 sm:p-8">
        <p className="eyebrow">Paso {stepIndex + 1} de {steps.length}</p>
        <h1>{item.title}</h1>
        <Status item={item} />
        <div className="space-y-2 rounded-xl bg-tint p-4 sm:p-5">
          <h2>Instrucción orientativa</h2><p>{item.simple_instruction}</p>
          <AudioPlayer key={rid} id={id} token={token} item={item} />
        </div>
        <p className="text-sm text-muted">Tu marca registra lo que preparaste. La institución revisará tu postulación.</p>
        <div className="actions border-t border-line pt-4">
          {item.applicability === 'APPLICABLE' && item.type !== 'INFORMATION' && <button className="action primary" disabled={busy} onClick={() => void change('/requirements/' + rid, 'PATCH', { status: item.completion === 'COMPLETED' ? 'PENDING' : 'COMPLETED' })}><Check aria-hidden />{item.completion === 'COMPLETED' ? 'Marcar pendiente' : 'Marcar como preparado'}</button>}
          {stepIndex > 0 && <button className="action" disabled={busy} onClick={() => void go(steps[stepIndex - 1].id)}><ArrowLeft aria-hidden /> Anterior</button>}
          {stepIndex < steps.length - 1 ? <button className="action" disabled={busy} onClick={() => void go(steps[stepIndex + 1].id)}>Siguiente <ArrowRight aria-hidden /></button> : <Link className="action" to={root + '/resumen'}>Ver resumen <ArrowRight aria-hidden /></Link>}
        </div>
        {error != null && <ErrorBox error={error} />}
      </section>
      <aside className="card space-y-4 p-5" aria-labelledby="fuente-original">
        <div className="section-title"><FileText aria-hidden /><h2 id="fuente-original">Fuente original</h2></div>
        <Source key={rid} path={procPath} references={item.verification_status === 'TEXT_MATCHED' ? item.sources : []} />
      </aside>
    </div>
  </div> : <Navigate to={root + '/ruta'} replace />
  if (screen !== 'ruta' && screen !== 'resumen') return <Navigate to={root + '/ruta'} replace />
  const summary = screen === 'resumen'
  const progress = session.progress
  const metrics = [
    ['Pendientes', progress.pending], ['Por determinar', progress.undetermined],
    ['Por revisar', progress.needs_review], ['Opcionales', progress.optional],
  ] as const
  return <section className="space-y-5">
    <div className="page-heading mb-0">
      <p className="eyebrow">{procedure.data.title}</p>
      <h1>{summary ? 'Resumen de tu postulación' : 'Mi ruta de postulación'}</h1>
      {summary && <p className="lead">Esta es una guía de preparación. Consulta las bases y envía tu solicitud mediante los canales de la institución.</p>}
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,21rem)]">
      <div className="card min-w-0">
        <div className="section-title border-b border-line px-4 py-4 sm:px-6"><ListChecks aria-hidden /><h2>Requisitos</h2></div>
        <ul className="divide-y divide-line">
          {session.route.map(step => <li key={step.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div className="flex min-w-0 flex-[1_1_13rem] items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tint text-accent"><FileText aria-hidden className="size-4" /></span>
              <div className="min-w-0 space-y-1"><p className="font-bold wrap-anywhere">{step.title}</p><Status item={step} /></div>
            </div>
            {step.applicability !== 'NOT_APPLICABLE' && <button className="action" disabled={busy} onClick={() => void go(step.id)} aria-label={'Abrir: ' + step.title}>Abrir <ArrowRight aria-hidden /></button>}
          </li>)}
        </ul>
      </div>
      <div className="card row-start-1 space-y-4 p-5 sm:p-6 lg:col-start-2">
        <div className="section-title"><CheckCircle2 aria-hidden /><h2>Tu avance</h2></div>
        <div className="space-y-3" aria-live="polite">
          {progress.percent === null ? <p className="text-sm text-muted">Sin requisitos aplicables confirmados.</p> : <>
            <label className="flex flex-wrap items-end justify-between gap-2 text-sm text-muted" htmlFor="advance"><span>{progress.completed} de {progress.applicable} preparados</span><strong className="text-2xl leading-none text-ink tabular-nums">{progress.percent}%</strong></label>
            <progress className="progress-track" id="advance" max={100} value={progress.percent} />
          </>}
          <dl className="grid grid-cols-2 gap-2">
            {metrics.map(([label, value]) => <div key={label} className="rounded-lg border border-line bg-canvas px-3 py-2"><dt className="text-xs text-muted">{label}</dt><dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}
          </dl>
        </div>
        {!summary && session.current_step && steps.some(step => step.id === session.current_step) && <button className="action primary w-full" disabled={busy} onClick={() => navigate(root + '/paso/' + session.current_step)}>Retomar último paso <ArrowRight aria-hidden /></button>}
      </div>
    </div>
    <div className="actions">
      <Link className="action" to={root + '/perfil'}><SlidersHorizontal aria-hidden /> Editar respuestas</Link>
      {summary ? <><Link className="action" to={root + '/ruta'}><ArrowLeft aria-hidden /> Volver a mi ruta</Link><button className="action destructive sm:ml-auto" disabled={busy} onClick={() => void remove()}>Eliminar sesión</button></> : <Link className="action primary" to={root + '/resumen'}>Ver resumen <ArrowRight aria-hidden /></Link>}
    </div>
    {error != null && <ErrorBox error={error} />}
  </section>
}

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><Shell /></BrowserRouter></QueryClientProvider>)

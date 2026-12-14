import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, CircleAlert, CircleHelp, Clock, Contrast, FileText, GraduationCap, ListChecks, LoaderCircle, SlidersHorizontal, Type } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError, closingDate, pathFor, sessionPath, uploadAccess, type Answer, type Procedure, type Session } from './api'
import { Catalog } from './Catalog'
import { Source } from './DocumentSource'
import { BasesLinks } from './DocumentGuidance'
import { GuidedRouteView, GuidedStepView, RouteStatus } from './GuidedViews'
import { UploadPdf } from './UploadPdf'
import { MyApplications } from './MyApplications'
import { applicationSummary, calendarDeadline, deadlineReminder, downloadText } from './applicationExport'
import { VoiceAnswer } from './VoiceAnswer'
import { DueReminders, forgetReminder, ReminderOptIn } from './ApplicationReminder'
import { applicationQuery, forgetApplication, saveApplication, savedApplications } from './savedApplications'
import studentPhoto from './assets/postulante.webp'
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const Privacy = lazy(() => import('./Privacy'))
const answerSchema = z.object({ answers: z.record(z.string(), z.union([z.string(), z.number().int(), z.boolean(), z.null()])) })
const heroExample = {
  title: 'Beca Excelencia 2026',
  daysLeft: 12,
  complete: 4,
  total: 6,
  documents: ['DNI', 'certificado de notas', 'carta de motivación'],
}
const horizonteExample = {
  deadline: '31 de enero de 2027',
  deadlineISO: '2027-01-31',
  steps: [
    { title: 'Formulario de postulación', description: 'Completa el formulario con los datos que te pide la institución.', type: 'Obligatorio', status: 'complete', page: 1, icon: ListChecks },
    { title: 'Constancia de matrícula', description: 'Si estás estudiando, pide una constancia de matrícula del periodo en curso.', type: 'Si aplica', status: 'unknown', page: 1, icon: FileText },
    { title: 'Constancia de egreso', description: 'Si ya egresaste, pide a tu centro de estudios un documento que lo confirme.', type: 'Si aplica', status: 'unknown', page: 1, icon: GraduationCap },
    { title: 'Revisa la fecha de cierre', description: 'Anota el último día para postular y planifica cuándo prepararás tus documentos.', type: 'Opcional', status: 'pending', page: 1, icon: CalendarDays },
  ],
} as const

const exampleStatuses = {
  complete: { label: 'Completado', icon: CheckCircle2, style: 'pill-positive' },
  unknown: { label: 'Por determinar', icon: CircleHelp, style: 'pill-caution' },
  pending: { label: 'Pendiente', icon: Clock, style: '' },
}

function errorText(error: unknown) { return error instanceof Error ? error.message : 'Intenta nuevamente.' }
function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div role="alert" className="notice notice-error flex-wrap"><CircleAlert aria-hidden /><p className="min-w-0 flex-1 wrap-anywhere">{errorText(error)}</p>{retry && <button className="action" onClick={retry}>Reintentar</button>}</div>
}

function Loading({ children }: { children: string }) {
  return <div role="status" className="card loading-panel">
    <span className="loading-lines" aria-hidden="true"><i /><i /><i /></span><span>{children}</span>
  </div>
}

function Brand() {
  return <Link className="brand" to="/" aria-label="Postula sin barreras, inicio">
    <img className="brand-mark" src={`${import.meta.env.BASE_URL}brand-mark.png`} alt="" width={36} height={36} />
    <span>Postula sin barreras</span>
  </Link>
}

function AccessibilityTools({ size, contrast, toggleSize, toggleContrast, label }: {
  size: boolean; contrast: boolean; toggleSize: () => void; toggleContrast: () => void; label: string
}) {
  return <div className="tools" role="group" aria-label={label}>
    <button type="button" aria-pressed={size} onClick={toggleSize}><Type aria-hidden /> Texto grande</button>
    <button type="button" aria-pressed={contrast} onClick={toggleContrast}><Contrast aria-hidden /> Alto contraste</button>
  </div>
}

function Shell() {
  const location = useLocation()
  const isHome = location.pathname === '/'
  const isUpload = location.pathname === '/subir-pdf'
  const header = useRef<HTMLElement>(null)
  const main = useRef<HTMLElement>(null)
  const [size, setSize] = useState(localStorage.getItem('postula.size') === 'large')
  const [contrast, setContrast] = useState(localStorage.getItem('postula.contrast') === 'on')
  const preferences = { size, contrast, toggleSize: () => setSize(value => !value), toggleContrast: () => setContrast(value => !value) }
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<{ mode: string }>('/health'), enabled: import.meta.env.DEV })
  const localNotice = import.meta.env.DEV && health.data?.mode === 'local' ? <p className={isHome ? 'site-frame mode-line' : 'mode-line'}>
    <span className="pill pill-caution" title="Convocatoria ficticia y extracción de ejemplo. AWS está desactivado."><span aria-hidden className="size-1.5 rounded-full bg-current" /> Modo local<span className="sr-only">. Convocatoria ficticia y extracción de ejemplo. AWS está desactivado.</span></span>
  </p> : null
  useLayoutEffect(() => {
    const nav = header.current
    const content = main.current
    if (!isHome || !nav || !content) return
    const measureHeader = () => content.style.setProperty('--home-header-height', `${nav.getBoundingClientRect().height}px`)
    measureHeader()
    const observer = new ResizeObserver(measureHeader)
    observer.observe(nav)
    return () => observer.disconnect()
  }, [isHome])
  useEffect(() => {
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [location.pathname])
  useEffect(() => {
    document.documentElement.classList.toggle('large', size)
    document.documentElement.classList.toggle('contrast', contrast)
    localStorage.setItem('postula.size', size ? 'large' : 'normal')
    localStorage.setItem('postula.contrast', contrast ? 'on' : 'off')
  }, [size, contrast])
  return <>
    <a className="skip" href="#contenido">Saltar al contenido</a>
    <header className="site-header" ref={header}><div className="site-frame bar">
      <Brand />
      <nav className="flex flex-wrap items-center gap-x-4" aria-label="Navegación principal">
        <NavLink className="nav-link" to="/convocatorias">Convocatorias</NavLink>
        <NavLink className="nav-link" to="/mis-postulaciones">Mis postulaciones</NavLink>
      </nav>
      <AccessibilityTools {...preferences} label="Preferencias de accesibilidad" />
    </div></header>
    <DueReminders />
    <main id="contenido" className={`min-h-[75vh] outline-none ${isHome ? 'home-main' : location.pathname === '/convocatorias' ? 'site-frame catalog-main' : isUpload ? 'site-frame upload-main' : 'site-frame py-6 sm:py-9'}`} tabIndex={-1} ref={main}>
      {!isHome && localNotice}
      <Routes>
        <Route path="/" element={<Home localNotice={localNotice} />} />
        <Route path="/convocatorias" element={<Catalog applications={savedApplications()} localMode={health.data?.mode === 'local'} />} />
        <Route path="/mis-postulaciones" element={<MyApplications />} />
        <Route path="/subir-pdf" element={<UploadPdf localMode={health.data?.mode === 'local'} />} />
        <Route path="/convocatorias/:id/:version" element={<Details />} />
        <Route path="/postulacion/:id/:screen" element={<Guided />} />
        <Route path="/postulacion/:id/paso/:rid" element={<Guided />} />
        <Route path="/privacidad" element={<Suspense fallback={<Loading>Cargando información de privacidad…</Loading>}><Privacy hasSavedApplications={savedApplications().length > 0} /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
    <footer className="site-footer">
      <div className="site-frame footer-grid">
        <div className="space-y-2"><Brand /><p className="max-w-[29ch]">Orientación para preparar tu postulación.</p></div>
        <nav aria-label="Enlaces del pie de página">
          <ul className="footer-links" role="list">
            <li><Link to="/convocatorias">Convocatorias</Link></li>
            <li><Link to="/privacidad">Privacidad</Link></li>
          </ul>
        </nav>
        <div className="space-y-3">
          <p className="max-w-[44ch]">La orientación no reemplaza a la institución convocante. Confirma siempre en las bases oficiales.</p>
          <AccessibilityTools {...preferences} label="Preferencias de accesibilidad del pie de página" />
        </div>
      </div>
      <div className="site-frame">
        <p className="border-t border-line py-4 text-xs text-muted">Proyecto para Hackathon AWS desde Cero · Reto 3: Impacto social</p>
      </div>
    </footer>
  </>
}
function Home({ localNotice }: { localNotice: ReactNode }) {
  const hasApplications = savedApplications().length > 0
  const [pausePreview, setPausePreview] = useState(false)
  const { title, daysLeft, complete, total, documents } = heroExample

  return <>
    <section className="home-first-view" aria-labelledby="inicio-titulo">
      {localNotice}
      <div className="site-frame hero-stage">
        <div className="hero-copy">
          <p className="eyebrow hero-kicker">Convocatorias educativas</p>
          <h1 id="inicio-titulo">Postula a tu próxima <em className="opportunity-accent">oportunidad.</em></h1>
          <p className="hero-lead">¿Viste una beca que te ilusiona? Te ayudamos a entender las bases y a preparar lo que necesitas, paso a paso.</p>
          <div className="hero-actions">
            <div className="actions">
              <Link className="action primary" to="/convocatorias">Explorar convocatorias <ArrowUpRight aria-hidden /></Link>
              <Link className="action hero-upload" to="/subir-pdf" aria-describedby="valor-pdf"><FileText aria-hidden /> Subir un PDF</Link>
              {hasApplications && <Link className="action" to="/mis-postulaciones">Mis postulaciones <ArrowRight aria-hidden /></Link>}
            </div>
            <p id="valor-pdf" className="text-sm text-ink">Sube las bases y te las explicamos en minutos.</p>
          </div>
          <ul className="hero-access" aria-label="Opciones de accesibilidad" role="list">
            <li>Lectura fácil</li><li>Alto contraste</li><li>Resumen en lenguaje simple</li>
          </ul>
        </div>
        <div className="hero-media">
          <div className="hero-portrait">
            <div className="hero-visual">
              <img src={studentPhoto} alt="Estudiante con un cuaderno junto a los arcos de sillar de Arequipa" width="1536" height="1024" fetchPriority="high" />
            </div>
            <span className="hero-sticker">Gratis</span>
          </div>
          <div className="hero-preview">
            <article className="card hero-result" data-paused={pausePreview} aria-labelledby="beca-ejemplo">
              <div className="flex items-start gap-3">
                <span className="hero-result-icon"><GraduationCap aria-hidden className="size-5" /></span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted">Ruta de ejemplo · simulación</p>
                  <h2 id="beca-ejemplo" className="text-base sm:text-lg">{title}</h2>
                </div>
              </div>
              <p className="text-sm font-semibold text-accent-strong"><CalendarDays aria-hidden className="me-1 inline size-4" /> Cierra en {daysLeft} días</p>
              <div className="space-y-1">
                <label className="block text-sm font-semibold" htmlFor="avance-ejemplo">{complete} de {total} requisitos listos</label>
                <progress className="hero-progress" id="avance-ejemplo" value={complete} max={total} />
              </div>
            </article>
            <div className="hero-documents"><FileText aria-hidden className="mt-0.5 size-4 shrink-0" /> <p><strong>Documentos que necesitas:</strong> {documents.join(', ')}.</p></div>
            <button type="button" className="hero-motion-control" aria-pressed={pausePreview} onClick={() => setPausePreview(!pausePreview)}>Pausar movimiento<span aria-hidden>{pausePreview ? ' ✓' : ''}</span></button>
          </div>
        </div>
      </div>
      <div className="site-frame route-scroll-cue">
        <a href="#ejemplo-ruta">Ver un ejemplo de ruta <ArrowDown aria-hidden className="size-4 shrink-0" /></a>
      </div>
    </section>
    <ExampleRoute paused={pausePreview} />
    <section className="closing-cta" aria-labelledby="cierre-titulo">
      <div className="site-frame closing-cta-inner">
        <h2 id="cierre-titulo">¿Tienes unas bases a la mano? <em>Súbelas y arma tu ruta.</em></h2>
        <Link className="action closing-upload" to="/subir-pdf"><FileText aria-hidden /> Subir un PDF</Link>
      </div>
    </section>
  </>
}

function ExampleRoute({ paused }: { paused: boolean }) {
  const timeline = useRef<HTMLOListElement>(null)
  const { steps, deadline, deadlineISO } = horizonteExample
  const requirements = steps.filter(step => step.type !== 'Opcional')
  const complete = requirements.filter(step => step.status === 'complete').length
  const unknown = requirements.filter(step => step.status === 'unknown').length

  useEffect(() => {
    if (!timeline.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        target.setAttribute('data-entered', '')
        observer.unobserve(target)
      }
    }, { threshold: 0.12 })
    for (const step of timeline.current.children) observer.observe(step)
    return () => observer.disconnect()
  }, [])

  return <section id="ejemplo-ruta" className="home-example" aria-labelledby="ejemplo-titulo" tabIndex={-1} data-motion-paused={paused}>
    <div className="site-frame route-layout">
      <div className="route-summary">
        <p className="eyebrow">Ejemplo de una ruta</p>
        <h2 id="ejemplo-titulo">Beca <em>Horizonte</em></h2>
        <span className="pill route-demo">Convocatoria ficticia</span>
        <div className="route-overview">
          <p><CalendarDays aria-hidden className="me-1 inline size-4" /> Cierre de ejemplo <time dateTime={deadlineISO} className="block font-bold">{deadline}</time></p>
          <div className="space-y-2">
            <label className="block font-bold" htmlFor="avance-horizonte">{complete} de {requirements.length} requisitos listos</label>
            <progress className="hero-progress" id="avance-horizonte" value={complete} max={requirements.length} />
            <p>{unknown} por determinar hasta conocer tu situación académica.</p>
          </div>
        </div>
      </div>
      <ol ref={timeline} className="route-timeline" role="list" aria-label="Pasos de la ruta de ejemplo">
        {steps.map(({ title, description, type, status, page, icon: Icon }, index) => {
          const { label, icon: StatusIcon, style } = exampleStatuses[status]
          return <li className="route-step" key={title}>
            <span className="route-number" aria-hidden="true">{index + 1}</span>
            <article className="card route-card">
              <div className="flex items-start gap-3">
                <span className="hero-result-icon"><Icon className="size-5" aria-hidden /></span>
                <div className="min-w-0 space-y-2">
                  <h3 className="text-base font-bold sm:text-lg">{title}</h3>
                  <div className="flex flex-wrap gap-1.5"><span className="pill route-type">{type}</span><span className={`pill ${style}`}><StatusIcon aria-hidden /> {label}</span></div>
                </div>
              </div>
              <div className="space-y-1"><p className="route-caption">Explicación de ejemplo</p><p className="text-sm text-muted">{description}</p></div>
              <div className="route-source">
                <p className="route-caption">Fuente original</p>
                <a className="action" href={`${import.meta.env.BASE_URL}bases-horizonte.pdf#page=${page}`}>
                  <FileText aria-hidden /> Ver bases (PDF, página {page})<span className="sr-only">: {title}</span>
                </a>
              </div>
            </article>
          </li>
        })}
      </ol>
    </div>
  </section>
}
function Details() {
  const { id = '', version = '' } = useParams()
  const path = pathFor(id, version)
  const navigate = useNavigate()
  const query = useQuery({ queryKey: [path], queryFn: () => api<Procedure>(path, 'GET', undefined, uploadAccess(path)) })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const queryClient = useQueryClient()
  const entries = savedApplications()
  const saved = entries.find(entry => entry.path === path) ?? entries.find(entry => !entry.path)
  const savedQuery = useQuery({
    queryKey: ['session', saved?.id],
    queryFn: () => applicationQuery(saved!).queryFn(),
    enabled: Boolean(saved),
  })
  const matching = savedQuery.data?.procedure_id === id && savedQuery.data.version === version
  const expired = savedQuery.error instanceof ApiError && savedQuery.error.status === 404
  async function start(procedure: Procedure) {
    setBusy(true); setError(undefined)
    try {
      const session = await api<Session & { token: string }>('/sessions', 'POST', { procedure_id: id, version }, uploadAccess(path))
      try {
        saveApplication({ id: session.session_id, token: session.token, path, title: procedure.title, deadline: closingDate(procedure)?.literal, savedAt: Date.now() })
      } catch (err) {
        await api(sessionPath(session.session_id), 'DELETE', undefined, session.token).catch(() => undefined)
        throw err
      }
      if (saved && expired) forgetApplication(saved.id)
      const { token, ...sessionData } = session
      queryClient.setQueryData(['session', session.session_id], sessionData)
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
      <section className="card editorial-panel space-y-5 p-5 sm:p-8 lg:p-10">
        <p className="eyebrow">{item.institution || 'Institución por confirmar'}</p>
        <h1>{item.title}</h1>
        {item.description && <p className="lead">{item.description}</p>}
        <BasesLinks path={path} />
        <p className="notice"><CircleAlert aria-hidden />{item.status === 'REVIEWED' ? 'Procedimiento revisado.' : 'Orientación generada a partir de las bases. Contrasta las instrucciones antes de postular.'}</p>
        {item.warnings.map(warning => <p className="notice" key={warning}><CircleAlert aria-hidden />{warning}</p>)}
        <div className="actions border-t border-line pt-5">
          {savedQuery.isError && !expired ? <ErrorBox error={savedQuery.error} retry={() => void savedQuery.refetch()} />
            : matching && !expired ? <Link className="action primary" to={'/postulacion/' + savedQuery.data!.session_id + '/ruta'}>Continuar postulación <ArrowRight aria-hidden /></Link>
            : <button className="action primary" disabled={busy || (!!saved && savedQuery.isPending)} onClick={() => void start(item)}>
              {busy ? 'Abriendo…' : saved && savedQuery.isPending ? 'Consultando tu avance…' : 'Iniciar postulación'}
              {busy ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <ArrowRight aria-hidden />}
            </button>}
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
function Profile({ procedure, session, submit }: { procedure: Procedure; session: Session; submit: (answers: Record<string, Answer>) => Promise<void> }) {
  const question = new URLSearchParams(useLocation().search).get('pregunta')
  const form = useForm({ resolver: zodResolver(answerSchema), defaultValues: { answers: session.answers } })
  useEffect(() => {
    if (!question || !procedure.questions.some(item => item.id === question)) return
    const frame = requestAnimationFrame(() => document.getElementById(`profile-question-${question}`)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [question, procedure.questions])
  return <form className="panel" onSubmit={form.handleSubmit(({ answers }) => submit(answers))}>
    <div className="space-y-3"><div className="section-title"><SlidersHorizontal aria-hidden /><p className="eyebrow">Perfil de postulación</p></div><h1>Cuéntanos tu situación</h1><p className="lead">Si tienes dudas, deja la respuesta en blanco o selecciona «No sé».</p></div>
    {procedure.questions.map(question => <div className="question" key={question.id}>
      <label htmlFor={`profile-question-${question.id}`}>{question.label}</label>
      {question.type === 'enum' || question.type === 'boolean' ?
        <select id={`profile-question-${question.id}`} defaultValue={String(session.answers[question.id] ?? '')} {...form.register(`answers.${question.id}`, { setValueAs: (value: string) => value === '' ? null : question.type === 'boolean' ? value === 'true' : value })}>
          <option value="">No sé</option>
          {(question.type === 'boolean' ? [{ value: 'true', label: 'Sí' }, { value: 'false', label: 'No' }] : question.options).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select> :
        <input id={`profile-question-${question.id}`} type={question.type === 'integer' ? 'number' : 'text'} step={question.type === 'integer' ? 1 : undefined} maxLength={120}
          {...form.register(`answers.${question.id}`, { setValueAs: (value: string) => value === '' ? null : question.type === 'integer' ? Number(value) : value })} />}
      <VoiceAnswer question={question} onAnswer={answer => form.setValue(`answers.${question.id}`, answer === null ? '' : answer, { shouldDirty: true, shouldValidate: true })} />
      {form.formState.errors.answers?.[question.id] && <p role="alert" className="text-sm font-semibold text-danger">Revisa el formato de tu respuesta.</p>}
    </div>)}
    <button className="action primary" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? 'Guardando…' : 'Ver mi ruta'}{form.formState.isSubmitting ? <LoaderCircle aria-hidden className="motion-safe:animate-spin" /> : <ArrowRight aria-hidden />}</button>
  </form>
}
function Guided() {
  const { id = '', screen, rid } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const saved = savedApplications().find(entry => entry.id === id)
  const token = saved?.token ?? ''
  const key = ['session', id]
  const query = useQuery({ queryKey: key, queryFn: () => api<Session>(sessionPath(id), 'GET', undefined, token), enabled: Boolean(token) })
  const session = query.data
  const procPath = session ? pathFor(session.procedure_id, session.version) : ''
  const procedure = useQuery({ queryKey: [procPath], queryFn: () => api<Procedure>(procPath, 'GET', undefined, uploadAccess(procPath)), enabled: Boolean(procPath) })
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const root = '/postulacion/' + id
  useEffect(() => setError(undefined), [screen, rid])
  useEffect(() => {
    if (!saved || saved.path || !procPath || !procedure.data) return
    try {
      saveApplication({ ...saved, path: procPath, title: procedure.data.title, deadline: closingDate(procedure.data)?.literal })
    } catch { /* The previous session remains readable if storage is full. */ }
  }, [saved, procPath, procedure.data])
  if (!token) return <section className="panel"><h1>Postulación no disponible</h1><Link className="action" to="/convocatorias">Elegir convocatoria <ArrowRight aria-hidden /></Link></section>
  if (query.isError || procedure.isError) return <ErrorBox error={query.error || procedure.error} retry={() => { void query.refetch(); if (procPath) void procedure.refetch() }} />
  if (!session || !procedure.data) return <Loading>Recuperando tu postulación…</Loading>
  const steps = session.route.filter(item => item.applicability !== 'NOT_APPLICABLE' || session.attachments?.[item.id])
  const item = steps.find(step => step.id === rid)
  const stepIndex = steps.findIndex(step => step.id === rid)
  async function change(path: string, method: string, body: Record<string, unknown>, next?: string) {
    setBusy(true); setError(undefined)
    try {
      const updated = await api<Session>(sessionPath(id) + path, method, { ...body, revision: session!.revision }, token)
      queryClient.setQueryData(key, updated)
      if (next) navigate(next)
      return true
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) void query.refetch()
      setError(err)
      return false
    } finally { setBusy(false) }
  }
  function go(step: string) { return change('/position', 'PATCH', { current_step: step }, root + '/paso/' + encodeURIComponent(step)) }
  async function remove() {
    if (!window.confirm('Se borrarán tus respuestas y tu avance. ¿Eliminar esta sesión?')) return
    setBusy(true)
    try {
      await api(sessionPath(id), 'DELETE', undefined, token)
      forgetApplication(id); forgetReminder(id); queryClient.removeQueries({ queryKey: key }); navigate('/mis-postulaciones')
    } catch (err) { setError(err) }
    finally { setBusy(false) }
  }
  const feedback = error != null ? <ErrorBox error={error} /> : null
  if (screen === 'perfil') return <div className="mx-auto max-w-4xl space-y-3"><Link className="back-link" to={root + '/ruta'}><ArrowLeft aria-hidden /> Volver a mi ruta</Link><Profile procedure={procedure.data} session={session} submit={async answers => { await change('/answers', 'PUT', { answers }, root + '/ruta') }} />{feedback}</div>
  if (rid) return item ? <GuidedStepView key={rid} item={item} session={session} procedure={procedure.data} index={stepIndex} steps={steps} id={id} token={token} path={procPath} root={root} busy={busy} go={go} prepare={complete => change('/requirements/' + encodeURIComponent(rid), 'PATCH', { status: complete ? 'COMPLETED' : 'PENDING' })} error={feedback} /> : <Navigate to={root + '/ruta'} replace />
  if (screen === 'ruta') return <GuidedRouteView procedure={procedure.data} session={session} path={procPath} root={root} busy={busy} go={go} error={feedback} />
  if (screen !== 'resumen') return <Navigate to={root + '/ruta'} replace />
  const progress = session.progress
  const overview = procedure.data
  const reminderDate = calendarDeadline(overview)
  const metrics = [
    ['Pendientes', progress.pending], ['Por determinar', progress.undetermined],
    ['Por revisar', progress.needs_review], ['Opcionales', progress.optional],
  ] as const
  return <section className="space-y-5">
    <div className="page-heading mb-0">
      <p className="eyebrow">{procedure.data.title}</p>
      <h1>Resumen de tu postulación</h1>
      <p className="lead">Esta es una guía de preparación. Consulta las bases y envía tu solicitud mediante los canales de la institución.</p>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,21rem)]">
      <div className="card min-w-0">
        <div className="section-title border-b border-line px-4 py-4 sm:px-6"><ListChecks aria-hidden /><h2>Requisitos</h2></div>
        <ul className="divide-y divide-line">
          {session.route.map(step => <li key={step.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <div className="flex min-w-0 flex-[1_1_13rem] items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tint text-accent"><FileText aria-hidden className="size-4" /></span>
              <div className="min-w-0 space-y-1"><p className="font-bold wrap-anywhere">{step.title}</p><RouteStatus item={step} /></div>
            </div>
            {(step.applicability !== 'NOT_APPLICABLE' || session.attachments?.[step.id]) && <button className="action" disabled={busy} onClick={() => void go(step.id)} aria-label={'Ver guía de ' + step.title}>Ver guía <ArrowRight aria-hidden /></button>}
          </li>)}
        </ul>
      </div>
      <div className="advance-panel card row-start-1 space-y-4 p-5 sm:p-6 lg:col-start-2">
        <div className="section-title"><CheckCircle2 aria-hidden /><h2>Tu avance</h2></div>
        <div className="space-y-3" aria-live="polite">
          {progress.percent === null ? <p className="text-sm text-muted">Sin requisitos aplicables confirmados.</p> : <>
            <label className="flex flex-wrap items-end justify-between gap-2 text-sm text-muted" htmlFor="advance"><span>{progress.completed} de {progress.applicable} preparados</span><strong className="text-2xl leading-none text-ink tabular-nums">{progress.percent}%</strong></label>
            <progress className="sr-only" id="advance" max={100} value={progress.percent} />
            <div className="progress-track" aria-hidden="true"><span style={{ width: progress.percent + '%' }} /></div>
          </>}
          <dl className="grid grid-cols-2 gap-2">
            {metrics.map(([label, value]) => <div key={label} className="rounded-lg border border-line bg-canvas px-3 py-2"><dt className="text-xs text-muted">{label}</dt><dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}
          </dl>
        </div>
      </div>
    </div>
    <div className="actions">
      <button type="button" className="action" onClick={() => downloadText('resumen-postulacion.txt', applicationSummary(overview, session), 'text/plain;charset=utf-8')}>Descargar resumen</button>
      {reminderDate && <button type="button" className="action" aria-describedby="recordatorio-ayuda" onClick={() => downloadText('recordatorio-postulacion.ics', deadlineReminder(overview.title, reminderDate, crypto.randomUUID()), 'text/calendar;charset=utf-8')}>Añadir recordatorio al calendario</button>}
      <Link className="action" to={root + '/perfil'}><SlidersHorizontal aria-hidden /> Editar respuestas</Link>
      <Link className="action" to={root + '/ruta'}><ArrowLeft aria-hidden /> Volver a mi ruta</Link><button className="action destructive sm:ml-auto" disabled={busy} onClick={() => void remove()}>Eliminar sesión</button>
    </div>
    {reminderDate && <p id="recordatorio-ayuda" className="text-sm text-muted">Importa el archivo en tu calendario para recibir un aviso el día anterior al cierre.</p>}
    {reminderDate && session.expires_at && <ReminderOptIn key={id + reminderDate} id={id} title={overview.title} date={reminderDate} expiresAt={session.expires_at} />}
    {feedback}
  </section>
}

createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><Shell /></BrowserRouter></QueryClientProvider>)

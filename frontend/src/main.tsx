import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Check, CheckCircle2, CircleAlert, CircleHelp, Clock, Contrast, ExternalLink, FileText, GraduationCap, Headphones, ListChecks, LoaderCircle, LockKeyhole, SlidersHorizontal, Type } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError, pathFor, sessionPath, sourceURL, uploadAccess, type Answer, type Evidence, type Procedure, type Requirement, type Session, type Summary } from './api'
import { UploadPdf } from './UploadPdf'
import studentPhoto from './assets/postulante.webp'
import './style.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const accessKey = 'postula.session'
const answerSchema = z.object({ answers: z.record(z.string(), z.union([z.string(), z.number().int(), z.boolean(), z.null()])) })
const labels = { APPLICABLE: 'Aplica a tu perfil', NOT_APPLICABLE: 'No aplica a tu perfil', UNDETERMINED: 'Por determinar', NEEDS_REVIEW: 'Revisa las bases' }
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

function access(): { id: string; token: string } | null {
  try { return JSON.parse(localStorage.getItem(accessKey) || 'null') } catch { return null }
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

function Status({ item }: { item: Requirement }) {
  const completed = item.applicability === 'APPLICABLE' && item.completion === 'COMPLETED'
  const uncertain = item.applicability === 'UNDETERMINED' || item.applicability === 'NEEDS_REVIEW'
  return <span className={'pill ' + (completed ? 'pill-positive' : uncertain ? 'pill-caution' : '')}>
    {completed ? <Check aria-hidden /> : uncertain ? <CircleHelp aria-hidden /> : null}
    {labels[item.applicability]}{!item.mandatory && ' · Opcional'}{completed && ' · Preparado'}
  </span>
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
      <nav aria-label="Navegación principal">
        <NavLink className="nav-link" to="/convocatorias">Convocatorias</NavLink>
      </nav>
      <AccessibilityTools {...preferences} label="Preferencias de accesibilidad" />
    </div></header>
    <main id="contenido" className={`min-h-[75vh] outline-none ${isHome ? 'home-main' : 'site-frame py-6 sm:py-9'}`} tabIndex={-1} ref={main}>
      {!isHome && localNotice}
      <Routes>
        <Route path="/" element={<Home localNotice={localNotice} />} />
        <Route path="/convocatorias" element={<Catalog />} />
        <Route path="/subir-pdf" element={<UploadPdf />} />
        <Route path="/convocatorias/:id/:version" element={<Details />} />
        <Route path="/postulacion/:id/:screen" element={<Guided />} />
        <Route path="/postulacion/:id/paso/:rid" element={<Guided />} />
        <Route path="/privacidad" element={<Privacy />} />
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
  const stored = access()
  const [pausePreview, setPausePreview] = useState(false)
  const { title, daysLeft, complete, total, documents } = heroExample

  return <>
    <section className="home-first-view" aria-labelledby="inicio-titulo">
      {localNotice}
      <div className="site-frame hero-stage">
        <div className="hero-copy">
          <p className="eyebrow hero-kicker">Convocatorias educativas</p>
          <h1 id="inicio-titulo">Postula a tu próxima <em>oportunidad.</em></h1>
          <p className="hero-lead">¿Viste una beca que te ilusiona? Te ayudamos a entender las bases y a preparar lo que necesitas, paso a paso.</p>
          <div className="hero-actions">
            <div className="actions">
              <Link className="action primary" to="/convocatorias">Explorar convocatorias <ArrowUpRight aria-hidden /></Link>
              <Link className="action hero-upload" to="/subir-pdf" aria-describedby="valor-pdf"><FileText aria-hidden /> Subir un PDF</Link>
              {stored && <Link className="action" to={'/postulacion/' + stored.id + '/ruta'}>Retomar mi postulación <ArrowRight aria-hidden /></Link>}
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
function Catalog() {
  const [cursor, setCursor] = useState<string>()
  const query = useQuery({ queryKey: ['catalog', cursor], queryFn: () => api<{ items: Summary[]; next_cursor: string | null }>('/procedures' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')) })
  return <>
    <div className="page-heading"><h1>Convocatorias</h1><p className="lead">Elige una oportunidad educativa o analiza las bases que ya tienes.</p><Link className="action" to="/subir-pdf">Subir un PDF <FileText aria-hidden /></Link></div>
    {query.isPending ? <Loading>Cargando convocatorias…</Loading> : query.isError ? <ErrorBox error={query.error} retry={() => void query.refetch()} /> :
      <><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{query.data.items.map(item => <article key={item.procedure_id + item.version} className="card opportunity-card flex flex-col items-start gap-4 p-5 sm:p-7">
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
    try { setUrl((await api<{ url: string }>(path + '/source', 'GET', undefined, uploadAccess(path))).url) }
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
  const query = useQuery({ queryKey: [path], queryFn: () => api<Procedure>(path, 'GET', undefined, uploadAccess(path)) })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  async function start() {
    setBusy(true); setError(undefined)
    try {
      const previous = access()
      const session = await api<Session & { token: string }>('/sessions', 'POST', { procedure_id: id, version }, uploadAccess(path))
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
      <section className="card editorial-panel space-y-5 p-5 sm:p-8 lg:p-10">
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
        const speech = new SpeechSynthesisUtterance([item.simple_instruction, ...(item.steps ?? [])].join(' '))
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
  const procedure = useQuery({ queryKey: [procPath], queryFn: () => api<Procedure>(procPath, 'GET', undefined, uploadAccess(procPath)), enabled: Boolean(procPath) })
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
      <section className="card editorial-panel space-y-5 p-5 sm:p-8">
        <p className="eyebrow">Paso {stepIndex + 1} de {steps.length}</p>
        <h1>{item.title}</h1>
        <Status item={item} />
        <div className="space-y-2 rounded-xl bg-tint p-4 sm:p-5">
          <h2>{item.steps?.length ? 'Cómo hacerlo paso a paso' : 'Qué necesitas hacer'}</h2>
          <p>{item.simple_instruction}</p>
          {!!item.steps?.length && <ol className="list-decimal space-y-2 pl-6">
            {item.steps.map((instruction, index) => <li key={index} className="wrap-anywhere pl-1">{instruction}</li>)}
          </ol>}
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
            {step.applicability !== 'NOT_APPLICABLE' && <button className="action" disabled={busy} onClick={() => void go(step.id)} aria-label={'Ver guía de ' + step.title}>Ver guía <ArrowRight aria-hidden /></button>}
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

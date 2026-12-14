import { useRef, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, CircleAlert, CircleHelp, Clock, FileText, GraduationCap, ListChecks, Search } from 'lucide-react'
import { api, pathFor, sessionPath, type Procedure, type Session, type Summary } from './api'
import { UploadPdf } from './UploadPdf'

const FILTER_THRESHOLD = 6
const CLOSE_SOON_DAYS = 14
const DETAIL_FRESHNESS = 5 * 60 * 1000
const MS_PER_DAY = 86_400_000
const fictitiousMarker = /\(\s*fictici[oa]\s*\)/gi
const filters = [
  { value: 'all', label: 'Todas las convocatorias' },
  { value: 'ENROLLED', label: 'Para estudiantes' },
  { value: 'GRADUATED', label: 'Para egresados' },
  { value: 'soon', label: `Cierra pronto (${CLOSE_SOON_DAYS} días)` },
]

function isReady(status: string) {
  return status === 'READY' || status === 'REVIEWED'
}

function routeStatus(status: string) {
  if (isReady(status)) return { label: 'Lista para usar', Icon: CheckCircle2, tone: 'pill-positive' }
  if (status === 'PENDING') return { label: 'Pendiente de análisis', Icon: Clock, tone: '' }
  if (status === 'PROCESSING') return { label: 'Procesando', Icon: Clock, tone: '' }
  if (status === 'FAILED') return { label: 'Error al procesar', Icon: CircleAlert, tone: 'pill-caution' }
  return { label: 'Estado no disponible', Icon: CircleHelp, tone: '' }
}

function closingDate(detail?: Procedure) {
  return detail?.dates.find(({ label }) => /(?:cierre|fecha l[ií]mite|[úu]ltimo d[ií]a).*(?:postul|inscri|solicitud)/i.test(label))
    ?? detail?.dates.find(({ label }) => /^(?:cierre|fecha l[ií]mite)$/i.test(label.trim()))
}

function closesSoon(iso?: string | null) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const limaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const remaining = (Date.parse(iso) - Date.parse(limaDate)) / MS_PER_DAY
  return remaining >= 0 && remaining <= CLOSE_SOON_DAYS
}

function Opportunity({ item, detail, loadingDetail, session }: {
  item: Summary; detail?: Procedure; loadingDetail: boolean; session?: Session
}) {
  const title = item.title.replace(fictitiousMarker, '').trim() || item.title
  const institution = item.institution?.replace(fictitiousMarker, '').trim()
  const fictitious = title !== item.title.trim() || institution !== item.institution?.trim() || item.procedure_id === 'beca-horizonte'
  const deadline = closingDate(detail)
  const total = detail?.requirements?.filter(requirement => requirement.type !== 'INFORMATION').length
  const status = detail?.status ?? item.status
  const { label, Icon, tone } = routeStatus(status)
  const href = `/convocatorias/${encodeURIComponent(item.procedure_id)}/${encodeURIComponent(item.version)}`
  const progressLabel = session ? `${session.progress.completed} de ${session.progress.applicable} requisitos listos` : ''
  return <article className="card opportunity-card">
    <div className="opportunity-identity">
      <span className="catalog-icon"><GraduationCap aria-hidden /></span>
      <div className="min-w-0 space-y-2">
        <p className="text-sm text-muted">{institution || 'Institución por confirmar'}</p>
        <h3 className="text-xl leading-tight font-extrabold tracking-tight sm:text-2xl">{title}</h3>
        {fictitious && <span className="pill pill-caution">Convocatoria ficticia</span>}
      </div>
    </div>
    <p className="opportunity-description">{item.description || 'Descripción no disponible.'}</p>
    <div className="opportunity-actions">
      <ul className="catalog-meta" role="list">
        <li className="pill"><CalendarDays aria-hidden />{deadline ? `Cierre: ${deadline.literal}` : loadingDetail ? 'Consultando fecha de cierre…' : 'Fecha de cierre no disponible'}</li>
        <li className="pill"><ListChecks aria-hidden />{total !== undefined ? `${total} ${total === 1 ? 'requisito' : 'requisitos'}` : loadingDetail ? 'Consultando requisitos…' : 'Cantidad de requisitos no disponible'}</li>
        <li className="pill"><FileText aria-hidden />{status === 'REVIEWED' ? 'Bases revisadas' : status === 'READY' ? 'Bases sin revisión' : 'Revisión no disponible'}</li>
      </ul>
      <span className={`pill ${tone}`}><Icon aria-hidden /> {label}</span>
      {session && <div className="w-full max-w-56 space-y-1 text-sm font-semibold">
        {session.progress.applicable > 0 ? <>
          <p>{progressLabel}</p>
          <progress className="hero-progress" aria-label={progressLabel} value={session.progress.completed} max={session.progress.applicable} />
        </> : <p>Aún no se ha determinado el progreso.</p>}
      </div>}
      {(session || isReady(status)) && <Link className="action primary catalog-arrow" to={session ? `/postulacion/${encodeURIComponent(session.session_id)}/ruta` : href} aria-label={`${session ? 'Continuar mi ruta' : 'Ver convocatoria'}: ${title}`}>
        {session ? 'Continuar mi ruta' : 'Ver convocatoria'} <ArrowRight aria-hidden />
      </Link>}
    </div>
  </article>
}

export function Catalog({ sessionAccess, localMode }: { sessionAccess: { id: string; token: string } | null; localMode: boolean }) {
  const [cursor, setCursor] = useState<string>()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const query = useQuery({ queryKey: ['catalog', cursor], queryFn: () => api<{ items: Summary[]; next_cursor: string | null }>('/procedures' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : '')) })
  const items = query.data?.items ?? []
  const details = useQueries({ queries: items.map(item => {
    const path = pathFor(item.procedure_id, item.version)
    return { queryKey: [path], queryFn: () => api<Procedure>(path), enabled: isReady(item.status), staleTime: DETAIL_FRESHNESS }
  }) })
  const sessionQuery = useQuery({
    queryKey: ['session', sessionAccess?.id],
    queryFn: () => api<Session>(sessionPath(sessionAccess!.id), 'GET', undefined, sessionAccess!.token),
    enabled: Boolean(sessionAccess?.id && sessionAccess.token),
  })
  const session = sessionQuery.isSuccess ? sessionQuery.data : undefined
  const paged = Boolean(cursor || query.data?.next_cursor)
  const showFilters = items.length >= FILTER_THRESHOLD
  const searchText = search.trim().toLocaleLowerCase('es')
  const waitingForFilters = showFilters && filter !== 'all' && details.some((result, index) => isReady(items[index].status) && result.isPending)
  const entries = items.map((item, index) => ({ item, detail: details[index].data, loadingDetail: isReady(item.status) && details[index].isPending }))
  const filtered = showFilters ? entries.filter(({ item, detail }) => {
    if (searchText && ![item.title, item.institution, item.description].some(value => value?.toLocaleLowerCase('es').includes(searchText))) return false
    if (filter === 'all') return true
    if (filter === 'soon') return closesSoon(closingDate(detail)?.iso)
    return Boolean(detail?.questions.find(question => question.id === 'academic_status' && question.type === 'enum')?.options.some(option => option.value === filter))
  }) : entries
  const matchingSession = session && items.some(item => item.procedure_id === session.procedure_id && item.version === session.version)

  function changePage(next?: string) {
    setCursor(next)
    setSearch('')
    setFilter('all')
    resultsHeading.current?.focus()
  }

  return <div className="catalog-page">
    <div className="catalog-heading">
      <p className="eyebrow hero-kicker">Convocatorias educativas</p>
      <h1>Elige tu <em className="opportunity-accent">oportunidad.</em></h1>
      <p className="lead text-ink">Encuentra una beca o programa de formación. Revisa sus requisitos y prepara tu postulación a tu ritmo.</p>
      <div className="actions">
        <Link className="action hero-upload" to="/subir-pdf"><FileText aria-hidden /> Subir un PDF</Link>
        {session && !matchingSession && <Link className="action catalog-arrow" to={`/postulacion/${encodeURIComponent(session.session_id)}/ruta`}>Continuar mi ruta <ArrowRight aria-hidden /></Link>}
      </div>
    </div>
    <section className="catalog-listing" aria-labelledby="catalogo-titulo">
      <div className="catalog-list-heading">
        <h2 id="catalogo-titulo" tabIndex={-1} ref={resultsHeading}>Convocatorias</h2>
        <p className="text-sm font-semibold text-muted" role="status">{query.isPending ? 'Cargando convocatorias…' : query.isError ? '' : waitingForFilters ? 'Consultando los datos para aplicar el filtro…' :
          `${filtered.length} ${filtered.length === 1 ? 'convocatoria disponible' : 'convocatorias disponibles'}${paged ? ' en esta página' : ''}`}</p>
      </div>
      {showFilters && <div className="catalog-filters">
        <div className="space-y-1"><label className="block text-sm font-semibold" htmlFor="buscar-convocatorias">Buscar convocatorias</label><div className="catalog-search"><Search aria-hidden /><input id="buscar-convocatorias" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Nombre o institución" /></div></div>
        <div className="space-y-1"><label className="block text-sm font-semibold" htmlFor="filtrar-convocatorias">Filtrar por</label><select id="filtrar-convocatorias" value={filter} onChange={event => setFilter(event.target.value)}>{filters.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
        {filter !== 'all' && <p className="text-sm text-muted sm:col-span-2">El filtro usa los perfiles o las fechas documentados en las bases disponibles.</p>}
      </div>}
      {query.isPending || waitingForFilters ? <div className="card catalog-skeleton" aria-hidden="true"><div className="loading-lines"><i /><i /><i /></div><div className="loading-lines"><i /><i /><i /></div><div className="loading-lines"><i /><i /></div></div> :
        query.isError ? <div className="card catalog-message">
          <p className="flex items-center gap-2 font-semibold" role="alert"><CircleAlert aria-hidden className="size-5 shrink-0" /> No pudimos cargar las convocatorias.</p>
          <button type="button" className="action" onClick={() => void query.refetch()}>Intentar de nuevo</button>
        </div> : filtered.length ? <ul className={`catalog-grid${filtered.length === 1 ? ' catalog-grid-single' : ''}`} role="list">
          {filtered.map(({ item, detail, loadingDetail }) => <li key={pathFor(item.procedure_id, item.version)}>
            <Opportunity item={item} detail={detail} loadingDetail={loadingDetail} session={session?.procedure_id === item.procedure_id && session.version === item.version ? session : undefined} />
          </li>)}
        </ul> : <div className="card catalog-message">
          <p className="font-semibold">{items.length ? 'No encontramos convocatorias con esos filtros.' : 'Por ahora no hay convocatorias publicadas.'}</p>
          {items.length ? <button type="button" className="action" onClick={() => { setSearch(''); setFilter('all'); resultsHeading.current?.focus() }}>Limpiar filtros</button> : <a className="action" href="#analiza-bases">Analiza tus propias bases <ArrowRight aria-hidden /></a>}
        </div>}
      {query.data && paged && <nav className="actions" aria-label="Páginas de convocatorias">
        {cursor && <button type="button" className="action" onClick={() => changePage()}><ArrowLeft aria-hidden /> Primera página</button>}
        {query.data.next_cursor && <button type="button" className="action" onClick={() => changePage(query.data?.next_cursor ?? undefined)}>Siguiente página <ArrowRight aria-hidden /></button>}
      </nav>}
    </section>
    <UploadPdf embedded localMode={localMode} />
  </div>
}

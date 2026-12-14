import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, FileText, ListChecks } from 'lucide-react'
import { analyzedPdfPaths, api, ApiError, closingDate, forgetAnalyzedPdf, pathFor, uploadAccess, type Procedure } from './api'
import { applicationQuery, forgetApplication, savedApplications, type SavedApplication } from './savedApplications'
import { pendingPdfKey, usePdfAnalysis } from './usePdfAnalysis'

function ApplicationCard({ entry, onForget }: { entry: SavedApplication; onForget: () => void }) {
  const session = useQuery(applicationQuery(entry))
  const data = session.data
  const preparation = data?.stages?.find(stage => stage.id === 'DOCUMENTS')?.progress ?? data?.progress
  const path = entry.path ?? (data ? pathFor(data.procedure_id, data.version) : '')
  const procedure = useQuery({
    queryKey: [path],
    queryFn: () => api<Procedure>(path, 'GET', undefined, uploadAccess(path)),
    enabled: Boolean(path) && !entry.title && !session.isError,
  })
  const deadline = entry.deadline ?? closingDate(procedure.data)?.literal
  const expired = session.error instanceof ApiError && session.error.status === 404

  return <article className="card space-y-3 p-5 sm:p-6">
    <div className="section-title"><ListChecks aria-hidden /><h2>{entry.title ?? procedure.data?.title ?? 'Postulación guardada'}</h2></div>
    {deadline && <p className="flex items-center gap-2 text-sm text-muted"><CalendarDays className="size-4 shrink-0" aria-hidden /> Cierre de postulaciones el {deadline}</p>}
    {session.isPending && <p role="status">Consultando tu avance…</p>}
    {expired ? <div className="space-y-2"><p>La sesión ya no está disponible.</p><button className="action" onClick={onForget}>Quitar de la lista</button></div>
      : session.isError ? <div className="space-y-2"><p role="alert">No pudimos consultar tu avance.</p><button className="action" onClick={() => void session.refetch()}>Reintentar</button></div>
      : data && <>
        <p>{preparation?.applicable ? `Preparación: ${preparation.completed} de ${preparation.applicable} requisitos listos` : 'Consulta el avance por etapas en tu ruta.'}</p>
        <Link className="action primary" to={`/postulacion/${encodeURIComponent(entry.id)}/ruta`}>Continuar <ArrowRight aria-hidden /></Link>
      </>}
  </article>
}

function AnalyzedPdfCard({ path, onForget }: { path: string; onForget: () => void }) {
  const procedure = useQuery({ queryKey: [path], queryFn: () => api<Procedure>(path, 'GET', undefined, uploadAccess(path)) })
  const expired = procedure.error instanceof ApiError && procedure.error.status === 404
  const deadline = closingDate(procedure.data)?.literal

  return <article className="card space-y-3 p-5 sm:p-6">
    <div className="section-title"><FileText aria-hidden /><h3>{procedure.data?.title ?? 'PDF analizado'}</h3></div>
    {deadline && <p className="text-sm text-muted">Cierre de postulaciones el {deadline}</p>}
    {procedure.isPending && <p role="status">Cargando la orientación…</p>}
    {expired ? <><p>El acceso a este PDF venció.</p><button type="button" className="action" onClick={onForget}>Quitar de la lista</button></>
      : procedure.isError ? <><p role="alert">No pudimos consultar esta orientación.</p><button type="button" className="action" onClick={() => void procedure.refetch()}>Reintentar</button></>
      : procedure.data && <Link className="action primary" to={path.replace('/procedures/', '/convocatorias/').replace('/versions/', '/')}>Ver orientación <ArrowRight aria-hidden /></Link>}
  </article>
}

export function MyApplications() {
  const [entries, setEntries] = useState(savedApplications)
  const [pdfs, setPdfs] = useState(analyzedPdfPaths)
  const [pendingToken] = useState(() => localStorage.getItem(pendingPdfKey) ?? '')
  const { job, analyzedPath } = usePdfAnalysis(pendingToken)
  useEffect(() => {
    if (analyzedPath) setPdfs(analyzedPdfPaths())
  }, [analyzedPath])
  const pdfsWithoutApplication = pdfs.filter(path => !entries.some(entry => entry.path === path))
  return <section className="catalog-page">
    <header className="catalog-heading">
      <h1>Mis postulaciones</h1>
      <p className="lead text-ink">Retoma tus postulaciones y consulta los PDF que analizaste en este navegador.</p>
    </header>
    {pendingToken && !job.error && (!job.data || job.data.status === 'PENDING' || job.data.status === 'PROCESSING') &&
      <p className="notice" role="status">Tu PDF se está analizando. Aparecerá aquí cuando esté listo.</p>}
    {entries.length ? <ul className="grid gap-4 sm:grid-cols-2" role="list">
      {entries.map(entry => <li key={entry.id}><ApplicationCard entry={entry} onForget={() => {
        forgetApplication(entry.id)
        setEntries(savedApplications())
      }} /></li>)}
    </ul> : !pdfsWithoutApplication.length && <div className="card catalog-message">
      <p>Todavía no tienes postulaciones guardadas.</p>
      <Link className="action primary" to="/convocatorias">Explorar convocatorias <ArrowRight aria-hidden /></Link>
    </div>}
    {pdfsWithoutApplication.length > 0 && <section className="space-y-3" aria-labelledby="pdf-analizados">
      <h2 id="pdf-analizados">PDF analizados</h2>
      <ul className="grid gap-4 sm:grid-cols-2" role="list">
        {pdfsWithoutApplication.map(path => <li key={path}><AnalyzedPdfCard path={path} onForget={() => {
          forgetAnalyzedPdf(path)
          setPdfs(analyzedPdfPaths())
        }} /></li>)}
      </ul>
    </section>}
  </section>
}

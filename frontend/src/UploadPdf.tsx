import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, FileUp } from 'lucide-react'
import { api, pathFor } from './api'

const pendingKey = 'postula.pending-upload'
const limits = 2 * 1024 * 1024
type Job = {
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'
  procedure_id?: string
  version?: string
  safe_error?: string
}

export function UploadPdf() {
  const [file, setFile] = useState<File>()
  const [token, setToken] = useState(() => localStorage.getItem(pendingKey) ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const job = useQuery({
    queryKey: ['public-upload', token.split('.')[0]],
    queryFn: () => api<Job>('/public-uploads/current', 'GET', undefined, token),
    enabled: Boolean(token),
    refetchInterval: query => {
      const current = query.state.data?.status
      return query.state.error || current === 'READY' || current === 'FAILED' ? false : 3000
    },
  })
  const result = job.data
  const ready = result?.status === 'READY' && result.procedure_id && result.version
  const active = Boolean(token) && !job.error && result?.status !== 'READY' && result?.status !== 'FAILED'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf') || file.size > limits || file.size === 0) {
      setError('Selecciona un PDF de hasta 2 MB.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await api<{ token: string }>('/public-uploads', 'POST', file)
      localStorage.setItem(pendingKey, response.token)
      setToken(response.token)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el PDF.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel">
    <div className="section-title"><FileUp aria-hidden /><h1>Subir bases PDF</h1></div>
    <p className="lead">Sube las bases de una convocatoria para encontrar sus requisitos y preparar tu ruta.</p>
    <p className="notice">Sube las bases públicas en PDF, con texto seleccionable o un escaneo legible. Evita documentos personales. El análisis usa IA y el acceso a esta carga vence en siete días.</p>
    <form className="question" onSubmit={submit}>
      <label htmlFor="public-pdf">Archivo PDF (máximo 2 MB)</label>
      <input id="public-pdf" type="file" accept="application/pdf,.pdf" onChange={event => { setFile(event.currentTarget.files?.[0]); setError('') }} required disabled={busy || active} />
      <button className="action primary justify-self-start" type="submit" disabled={!file || busy || active}>{busy ? 'Subiendo…' : 'Analizar PDF'}</button>
    </form>
    {error && <p className="notice notice-error" role="alert">{error}</p>}
    {active && <p className="notice" role="status">{result?.status === 'PROCESSING' ? 'Analizando requisitos y fuentes…' : 'El PDF está en cola. Puedes volver a esta pantalla para consultar el avance.'}</p>}
    {job.error && <p className="notice notice-error" role="alert">{job.error.message} <button className="action" onClick={() => void job.refetch()}>Reintentar consulta</button></p>}
    {result?.status === 'FAILED' && <p className="notice notice-error" role="alert">{result.safe_error || 'No se pudo analizar el PDF.'}</p>}
    {ready && <Link className="action primary" to={'/convocatorias/' + result.procedure_id + '/' + result.version}
      onClick={() => localStorage.setItem('postula.upload:' + pathFor(result.procedure_id!, result.version!), token)}>
      Ver mi orientación <ArrowRight aria-hidden />
    </Link>}
  </section>
}

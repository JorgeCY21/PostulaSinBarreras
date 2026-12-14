import { useId, useState, type DragEvent, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, CircleAlert, Clock, FileUp, ListChecks } from 'lucide-react'
import { api, ApiError, pathFor } from './api'

const pendingKey = 'postula.pending-upload'
const limits = 2 * 1024 * 1024
const pollInterval = 3000
type Job = {
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'
  procedure_id?: string
  version?: string
  safe_error?: string
}

export function UploadPdf({ embedded = false, localMode = false }: { embedded?: boolean; localMode?: boolean }) {
  const inputId = useId()
  const [file, setFile] = useState<File>()
  const [token, setToken] = useState(() => localStorage.getItem(pendingKey) ?? '')
  const [fileError, setFileError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const job = useQuery({
    queryKey: ['public-upload', token.split('.')[0]],
    queryFn: () => api<Job>('/public-uploads/current', 'GET', undefined, token),
    enabled: Boolean(token),
    refetchInterval: query => {
      const current = query.state.data?.status
      return query.state.error || current === 'READY' || current === 'FAILED' ? false : pollInterval
    },
  })
  const result = job.data
  const ready = result?.status === 'READY' && result.procedure_id && result.version ? { id: result.procedure_id, version: result.version } : null
  const active = Boolean(token) && !job.error && result?.status !== 'READY' && result?.status !== 'FAILED'
  const failed = !job.error && result?.status === 'FAILED'
  const disabled = busy || active

  function selectFile(next?: File) {
    setSubmitError('')
    setFileError(next && (!next.name.toLowerCase().endsWith('.pdf') || next.size > limits || next.size === 0)
      ? 'Elige un PDF que no esté vacío y pese como máximo 2 MB.' : '')
    setFile(next)
  }

  function dropFile(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (disabled) return
    if (event.dataTransfer.files.length > 1) {
      setFile(undefined)
      setSubmitError('')
      setFileError('Selecciona un solo PDF por análisis.')
      return
    }
    if (event.dataTransfer.files[0]) selectFile(event.dataTransfer.files[0])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || fileError || disabled) return
    setBusy(true)
    setSubmitError('')
    try {
      const response = await api<{ token: string }>('/public-uploads', 'POST', file)
      localStorage.setItem(pendingKey, response.token)
      setToken(response.token)
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'No pudimos subir el PDF. Comprueba tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  return <section id={embedded ? 'analiza-bases' : undefined} tabIndex={embedded ? -1 : undefined} aria-labelledby={`${inputId}-title`} className={embedded ? 'upload-entry' : 'panel upload-page'}>
    <div className="upload-intro">
      <span className="catalog-icon"><FileUp aria-hidden /></span>
      {embedded ? <h2 id={`${inputId}-title`}>Analiza tus propias bases</h2> : <h1 id={`${inputId}-title`}>Subir bases PDF</h1>}
      <p className="max-w-[45ch] text-sm text-muted">Sube las bases de una convocatoria para encontrar sus requisitos y preparar tu ruta.</p>
      {embedded && <Link className="action hero-upload" to="/subir-pdf"><FileUp aria-hidden /> Subir un PDF</Link>}
      <p className="text-sm text-muted">Usa bases públicas con texto seleccionable o un escaneo legible. Evita documentos personales. El análisis usa IA y el acceso a la carga vence en siete días.</p>
      {localMode && <p className="text-sm font-semibold text-caution">En modo local puedes explorar el catálogo. El análisis de PDF está disponible en la demo en AWS.</p>}
    </div>
    <div className="upload-workflow">
      <form className="grid gap-3" onSubmit={submit}>
        <div className="pdf-dropzone" data-dragging={dragging} data-disabled={disabled}
          onDragOver={event => {
            event.preventDefault()
            event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
            if (!disabled && event.dataTransfer.types.includes('Files')) setDragging(true)
          }}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
          onDrop={dropFile}>
          <FileUp aria-hidden className="size-5 text-accent" />
          <p className="font-bold">Selecciona las bases en PDF</p>
          <p id={`${inputId}-help`} className="text-sm text-muted">Arrastra un PDF aquí o elígelo con el botón. Máximo 2 MB.</p>
          <input id={inputId} type="file" accept="application/pdf,.pdf" className="pdf-file-input sr-only" aria-label="Elegir PDF" aria-describedby={`${inputId}-help${fileError ? ` ${inputId}-error` : ''}`} aria-invalid={Boolean(fileError)} disabled={disabled}
            onChange={event => { selectFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
          <label htmlFor={inputId} className="action pdf-file-button" aria-hidden="true">Elegir PDF</label>
          {file && <p className="text-sm font-semibold wrap-anywhere" role="status">Archivo seleccionado: {file.name}</p>}
          {fileError && <p className="text-sm font-semibold text-danger" id={`${inputId}-error`} role="alert">{fileError}</p>}
        </div>
        <button className="action primary justify-self-start" type="submit" disabled={!file || Boolean(fileError) || disabled}>{busy ? 'Subiendo…' : failed || submitError ? 'Reintentar análisis' : 'Analizar PDF'}</button>
      </form>
      {submitError && <p className="notice notice-error" role="alert"><CircleAlert aria-hidden />{submitError}</p>}
      <div className="upload-status" role="status" aria-atomic="true">
        {(busy || active || ready) && <p className="notice">
          {ready && !busy ? <CheckCircle2 aria-hidden /> : result?.status === 'PROCESSING' && !busy ? <ListChecks aria-hidden /> : <Clock aria-hidden />}
          <span>{busy ? 'Subiendo el PDF…' : ready ? 'Listo. Ya puedes consultar la orientación.' : result?.status === 'PROCESSING' ? 'Procesando. Estamos identificando los requisitos y sus fuentes.' : result?.status === 'PENDING' ? 'Pendiente. El PDF está en cola y puedes volver aquí para revisar el avance.' : 'Consultando el estado del análisis…'}</span>
        </p>}
      </div>
      {job.error && <div className="space-y-2">
        <p className="notice notice-error" role="alert"><CircleAlert aria-hidden />No pudimos consultar el estado del PDF.</p>
        <button className="action" type="button" disabled={job.isFetching} onClick={() => void job.refetch()}>Intentar de nuevo</button>
      </div>}
      {!busy && (failed || (!job.error && result?.status === 'READY' && !ready)) && <p className="notice notice-error" role="alert"><CircleAlert aria-hidden /><span>{result?.safe_error || 'No pudimos obtener la orientación de este PDF.'}{!file && ' Selecciona un PDF para intentarlo de nuevo.'}</span></p>}
      {ready && !busy && <Link className="action primary justify-self-start" to={`/convocatorias/${encodeURIComponent(ready.id)}/${encodeURIComponent(ready.version)}`}
        onClick={() => localStorage.setItem('postula.upload:' + pathFor(ready.id, ready.version), token)}>
        Ver mi orientación <ArrowRight aria-hidden />
      </Link>}
    </div>
  </section>
}

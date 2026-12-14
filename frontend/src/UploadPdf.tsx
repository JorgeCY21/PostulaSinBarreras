import { useId, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, CheckCircle2, CircleAlert, Clock, FileUp, Info, ListChecks, LockKeyhole, ScanText } from 'lucide-react'
import { api, ApiError, pathFor } from './api'

const pendingKey = 'postula.pending-upload'
const maxPdfBytes = 2 * 1024 * 1024
const pollInterval = 3000
const guideSteps = [
  { Icon: FileUp, label: 'Sube el PDF' },
  { Icon: ScanText, label: 'Lo analizamos' },
  { Icon: ListChecks, label: 'Recibe tu ruta' },
]
const beforeUpload = [
  { Icon: BookOpen, label: 'Usa las bases públicas, con texto seleccionable o un escaneo legible.' },
  { Icon: LockKeyhole, label: 'Evita subir documentos personales.' },
  { Icon: ScanText, label: 'El análisis usa inteligencia artificial (IA).' },
  { Icon: Clock, label: 'El acceso a la carga vence en siete días.' },
]
type Job = {
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'
  procedure_id?: string
  version?: string
  safe_error?: string
}

function validatePdf(file?: File) {
  if (!file) return ''
  if (!file.name.toLowerCase().endsWith('.pdf')) return 'Este archivo no es un PDF. Elige un archivo .pdf.'
  if (file.size === 0) return 'El PDF está vacío. Elige otro archivo.'
  if (file.size > maxPdfBytes) return 'El PDF pesa más de 2 MB. Elige un archivo más pequeño.'
  return ''
}

function formatFileSize(size: number) {
  if (size < 1024) return `${size} ${size === 1 ? 'byte' : 'bytes'}`
  const format = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 })
  return size < 1024 * 1024 ? `${format.format(size / 1024)} KB` : `${format.format(size / (1024 * 1024))} MB`
}

export function UploadPdf({ embedded = false, localMode = false }: { embedded?: boolean; localMode?: boolean }) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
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
  const cannotSubmit = !file || Boolean(fileError) || disabled
  const submitLabel = busy ? 'Subiendo…' : active ? result?.status === 'PROCESSING' ? 'Analizando…' : result?.status === 'PENDING' ? 'En cola…' : 'Consultando…'
    : failed || submitError ? 'Reintentar análisis' : 'Analizar PDF'
  const submitHint = busy ? 'Espera a que termine la carga.' : active ? 'Puedes volver a esta página para consultar el avance.'
    : fileError ? 'Elige un PDF válido para continuar.' : !file ? 'Elige un PDF para continuar.' : ''

  function selectFile(next?: File) {
    setSubmitError('')
    setFileError(validatePdf(next))
    setFile(next)
  }

  function removeFile() {
    selectFile()
    input.current?.focus()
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
    if (!file || cannotSubmit) return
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

  const localNotice = localMode && <p className="notice upload-local-note">
    <Info aria-hidden /> <span>El análisis de PDF está disponible en la demo en AWS. Desde el modo local puedes explorar <Link to="/convocatorias" className="font-medium underline">Convocatorias</Link>.</span>
  </p>

  return <section id={embedded ? 'analiza-bases' : undefined} tabIndex={embedded ? -1 : undefined} aria-labelledby={`${inputId}-title`} className={embedded ? 'upload-entry' : 'upload-page'}>
    <div className="upload-intro">
      {embedded ? <>
        <span className="catalog-icon"><FileUp aria-hidden /></span>
        <h2 id={`${inputId}-title`}>Analiza tus propias bases</h2>
        <p className="max-w-[45ch] text-sm text-muted">Sube las bases de una convocatoria para encontrar sus requisitos y preparar tu ruta.</p>
        <Link className="action hero-upload" to="/subir-pdf"><FileUp aria-hidden /> Subir un PDF</Link>
        <p className="text-sm text-muted">Usa bases públicas con texto seleccionable o un escaneo legible. Evita documentos personales. El análisis usa IA y el acceso a la carga vence en siete días.</p>
        {localNotice}
      </> : <>
        <p className="eyebrow hero-kicker">Subir bases PDF</p>
        <h1 id={`${inputId}-title`}>Sube las <em className="opportunity-accent">bases.</em></h1>
        <p className="lead text-ink">Descubre qué te piden y arma tu ruta de postulación, paso a paso.</p>
      </>}
    </div>
    <div className="upload-workflow">
      <form className="upload-form" onSubmit={submit}>
        <div className="pdf-dropzone" data-dragging={dragging} data-disabled={disabled}
          onDragOver={event => {
            event.preventDefault()
            event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
            if (!disabled && event.dataTransfer.types.includes('Files')) setDragging(true)
          }}
          onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
          onDrop={dropFile}>
          <span className="pdf-drop-icon" aria-hidden><FileUp /></span>
          <p className="pdf-drop-title">{dragging ? 'Suelta el PDF aquí' : 'Selecciona las bases en PDF'}</p>
          <p id={`${inputId}-help`} className="max-w-[36ch] text-sm text-muted">Arrastra un PDF aquí o elígelo con el botón. Máximo 2 MB.</p>
          {!embedded && <p className="text-sm text-muted">Usa bases públicas y evita documentos personales.</p>}
          <input ref={input} id={inputId} type="file" accept="application/pdf,.pdf" className="pdf-file-input sr-only" aria-label="Elegir PDF" aria-describedby={`${inputId}-help${fileError ? ` ${inputId}-error` : ''}`} aria-invalid={Boolean(fileError)} disabled={disabled}
            onChange={event => { selectFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
          <label htmlFor={inputId} className="action pdf-file-button" aria-hidden="true">Elegir PDF</label>
        </div>
        <div className="pdf-selection-summary" role="status" aria-atomic="true">
          {file && !fileError && <div className="pdf-selection">
            <CheckCircle2 className="pdf-selection-check size-5 shrink-0" aria-hidden />
            <p className="min-w-0 wrap-anywhere"><strong className="block">{file.name}</strong><span className="text-xs text-muted">PDF seleccionado · {formatFileSize(file.size)}</span></p>
            {!disabled && <button type="button" className="action" onClick={removeFile}>Quitar<span className="sr-only"> el PDF seleccionado</span></button>}
          </div>}
        </div>
        {fileError && <p className="notice notice-error" id={`${inputId}-error`} role="alert"><CircleAlert aria-hidden />{fileError}</p>}
        <div className="pdf-submit-area">
          {!embedded && localNotice}
          <div className="pdf-submit">
            <button className="action primary pdf-submit-button" type="submit" aria-disabled={cannotSubmit} aria-describedby={submitHint ? `${inputId}-submit-help` : undefined}>{submitLabel}</button>
            {submitHint && <p id={`${inputId}-submit-help`} className="text-sm text-muted">{submitHint}</p>}
          </div>
        </div>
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
    {!embedded && <div className="upload-guide">
      <section aria-labelledby={`${inputId}-steps`}>
        <h2 id={`${inputId}-steps`}>Cómo funciona</h2>
        <ol className="upload-steps" role="list">
          {guideSteps.map(({ Icon, label }, index) => <li key={label}><Icon aria-hidden className="size-4 shrink-0" /><span><span className="sr-only">Paso {index + 1}: </span>{label}</span></li>)}
        </ol>
      </section>
      <section className="upload-before" aria-labelledby={`${inputId}-before`}>
        <h2 id={`${inputId}-before`}>Antes de subir</h2>
        <ul role="list">
          {beforeUpload.map(({ Icon, label }) => <li key={label}><Icon aria-hidden className="size-4 shrink-0" /><span>{label}</span></li>)}
        </ul>
      </section>
    </div>}
  </section>
}

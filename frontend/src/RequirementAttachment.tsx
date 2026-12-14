import { useId, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError, base, sessionPath, type Session } from './api'
import { downloadFile } from './applicationExport'

export function RequirementAttachment({ session, requirementId, token, canAttach }: {
  session: Session; requirementId: string; token: string; canAttach: boolean
}) {
  const fieldId = useId()
  const queryClient = useQueryClient()
  const key = ['session', session.session_id]
  const path = `${sessionPath(session.session_id)}/requirements/${encodeURIComponent(requirementId)}/attachment`
  const saved = session.attachments?.[requirementId]
  const attachment = saved && saved.expires_at * 1000 > Date.now() ? saved : undefined
  const [file, setFile] = useState<File>()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fileInputKey, setFileInputKey] = useState(0)

  async function perform(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try { await action() }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) void queryClient.invalidateQueries({ queryKey: key })
      setError(failure instanceof Error ? failure.message : 'No pudimos completar la operación.')
    } finally { setBusy(false) }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || !consent || busy) return
    void perform(async () => {
      if (file.size > 2 * 1024 * 1024 || file.size === 0 || !file.name.toLowerCase().endsWith('.pdf')) {
        throw new Error('Selecciona un PDF de hasta 2 MB.')
      }
      const updated = await api<Session>(`${path}?revision=${session.revision}&consent=true`, 'PUT', file, token)
      queryClient.setQueryData(key, updated)
      setFile(undefined)
      setConsent(false)
      setFileInputKey(current => current + 1)
      setMessage('Documento guardado. Revisa las observaciones.')
    })
  }

  function remove() {
    void perform(async () => {
      const updated = await api<Session>(`${path}?revision=${session.revision}`, 'DELETE', undefined, token)
      queryClient.setQueryData(key, updated)
      setMessage('Adjunto eliminado.')
    })
  }

  function download() {
    void perform(async () => {
      const response = await fetch(base + path, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })
      if (!response.ok) throw new Error('El adjunto ya no está disponible. Actualiza la página para comprobar su estado.')
      downloadFile('documento-adjunto.pdf', await response.blob())
    })
  }

  return <section className="w-full space-y-3 border-t border-line pt-4" aria-labelledby={fieldId + '-title'}>
    <h2 id={fieldId + '-title'}>Adjunto privado</h2>
    <p className="text-sm text-muted">La revisión preliminar busca campos en el texto del PDF. La institución verifica su contenido y decide si es válido.</p>
    {attachment && <div className="space-y-2 rounded-lg bg-tint p-3 text-sm">
      {attachment.detected.length > 0 && <p><strong>Campos detectados:</strong> {attachment.detected.join(', ')}.</p>}
      {attachment.not_detected.length > 0 && <p><strong>Campos que debes comprobar:</strong> {attachment.not_detected.join(', ')}.</p>}
      {attachment.conflicts.length > 0 && <p><strong>Posibles inconsistencias:</strong> hay valores distintos para {attachment.conflicts.join(', ')}.</p>}
      {!attachment.detected.length && !attachment.not_detected.length && <p>Las bases no indican campos verificables para este requisito. Revisa el documento manualmente.</p>}
      <div className="actions">
        <button type="button" className="action" disabled={busy} onClick={download}>Descargar adjunto</button>
        <button type="button" className="action destructive" disabled={busy} onClick={remove}>Eliminar adjunto</button>
      </div>
    </div>}
    {canAttach && <form className="grid gap-2" onSubmit={upload}>
      <label htmlFor={fieldId} className="text-sm font-semibold">{attachment ? 'Elegir PDF de reemplazo' : 'Elegir PDF con texto seleccionable'}</label>
      <input key={fileInputKey} id={fieldId} type="file" accept=".pdf,application/pdf" disabled={busy} onChange={event => {
        setFile(event.currentTarget.files?.[0])
        setConsent(false)
        setError('')
      }} />
      {file && <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={consent} disabled={busy} onChange={event => setConsent(event.currentTarget.checked)} />
        <span>Autorizo la revisión del PDF en esta sesión. El acceso vence en un máximo de siete días y puedo eliminarlo antes.</span>
      </label>}
      <button type="submit" className="action justify-self-start" disabled={!file || !consent || busy}>{attachment ? 'Reemplazar y revisar' : 'Adjuntar y revisar'}</button>
    </form>}
    {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    <p className="text-sm text-muted" role="status">{busy ? 'Procesando el adjunto…' : message}</p>
  </section>
}

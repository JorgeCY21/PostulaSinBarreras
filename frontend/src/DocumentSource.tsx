import { useState } from 'react'
import { CircleAlert, ExternalLink, FileText } from 'lucide-react'
import { api, sourceURL, uploadAccess, type Evidence } from './api'

export function Source({ path, references = [], compact = false }: { path: string; references?: Evidence[]; compact?: boolean }) {
  const [opening, setOpening] = useState(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const pages = [...new Set(references.map(item => item.page))]

  async function load() {
    setOpening(true)
    setError('')
    try { setUrl((await api<{ url: string }>(path + '/source', 'GET', undefined, uploadAccess(path))).url) }
    catch (err) { setError(err instanceof Error ? err.message : 'No pudimos preparar el enlace. Intenta nuevamente.') }
    finally { setOpening(false) }
  }

  const pageLabel = pages.length === 1 ? `página ${pages[0]}` : `páginas ${pages.join(', ')}`
  const label = opening ? 'Preparando enlace…' : url ? 'Renovar enlace a las bases' : compact && pages.length ? `Ver bases, ${pageLabel}` : 'Consultar bases originales'
  return <div className={compact ? 'space-y-2' : 'source'}>
    {!compact && references.map(({ page, excerpt }) => <blockquote key={page + excerpt}><p className="whitespace-pre-wrap">{excerpt}</p><cite>PDF original, página {page}</cite></blockquote>)}
    <button type="button" className="action" onClick={load} disabled={opening}><FileText aria-hidden />{label}</button>
    <div aria-live="polite">
      {url && <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">{(pages.length ? pages : [undefined]).map(page => <li key={page ?? 'pdf'}><a className="inline-flex min-h-11 items-center gap-1 underline" href={sourceURL(url, page)} target="_blank" rel="noreferrer">{page ? `Abrir página ${page}` : 'Abrir PDF'} (nueva pestaña) <ExternalLink aria-hidden className="size-3.5 shrink-0" /></a></li>)}</ul>}
    </div>
    {error && <p className="notice notice-error" role="alert"><CircleAlert aria-hidden />{error}</p>}
  </div>
}

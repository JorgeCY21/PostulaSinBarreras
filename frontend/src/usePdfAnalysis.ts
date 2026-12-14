import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, pathFor, saveAnalyzedPdf } from './api'

export const pendingPdfKey = 'postula.pending-upload'

type Job = {
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED'
  procedure_id?: string
  version?: string
  safe_error?: string
}

export function usePdfAnalysis(token: string) {
  const job = useQuery({
    queryKey: ['public-upload', token.split('.')[0]],
    queryFn: () => api<Job>('/public-uploads/current', 'GET', undefined, token),
    enabled: Boolean(token),
    refetchInterval: query => {
      const status = query.state.data?.status
      return query.state.error || status === 'READY' || status === 'FAILED' ? false : 3000
    },
  })
  const result = job.data
  const analyzed = token && !job.error && result?.status === 'READY' && result.procedure_id && result.version
    ? { id: result.procedure_id, version: result.version } : null
  const analyzedPath = analyzed ? pathFor(analyzed.id, analyzed.version) : ''
  useEffect(() => {
    if (!analyzedPath) return
    saveAnalyzedPdf(analyzedPath, token)
    if (localStorage.getItem(pendingPdfKey) === token) localStorage.removeItem(pendingPdfKey)
  }, [analyzedPath, token])
  return { job, analyzed, analyzedPath }
}

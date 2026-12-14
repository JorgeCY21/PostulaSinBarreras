export const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'
export type Answer = string | number | boolean | null
export type Evidence = { page: number; excerpt: string }
export type Stage = 'DOCUMENTS' | 'SCREENING' | 'EXAM' | 'INTERVIEW' | 'RESULTS' | 'OTHER'
export type StageSummary = { id: Stage; locked: boolean; gate: Evidence | null; progress: Session['progress'] }
export const stageLabels: Record<Stage, string> = {
  DOCUMENTS: 'Inscripción y documentos',
  SCREENING: 'Revisión de expedientes',
  EXAM: 'Evaluaciones y exámenes',
  INTERVIEW: 'Entrevista',
  RESULTS: 'Resultados y cierre',
  OTHER: 'Otros pasos',
}
export type Condition = { op: 'AND' | 'OR'; args: Condition[] } | { op: 'EQ' | 'NEQ' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'IN' | 'EXISTS'; field: string }
export type Question = { id: string; label: string; type: 'enum' | 'boolean' | 'integer' | 'string'; options: { value: string; label: string }[] }
export type Requirement = { id: string; title: string; type: string; simple_instruction: string; steps?: string[]; sources: Evidence[]; mandatory: boolean; condition?: Condition | null; applicability: 'APPLICABLE' | 'NOT_APPLICABLE' | 'UNDETERMINED' | 'NEEDS_REVIEW'; verification_status: string; completion: string; stage?: Stage; stage_locked?: boolean; institution_scope?: 'PUBLIC' | 'PRIVATE' | 'ANY' | 'UNSPECIFIED'; key_details?: { label: string; source: Evidence }[] }
export type Summary = { procedure_id: string; version: string; title: string; institution: string | null; description: string | null; status: string }
export type Procedure = Omit<Summary, 'procedure_id' | 'version'> & {
  dates: { label: string; literal: string; iso?: string | null; sources: Evidence[] }[];
  requirements: Pick<Requirement, 'id' | 'type' | 'mandatory'>[];
  questions: Question[];
  warnings: string[];
}
export type Session = {
  session_id: string; procedure_id: string; version: string; revision: number; current_step: string | null;
  expires_at?: number;
  answers: Record<string, Answer>; route: Requirement[];
  attachments?: Record<string, AttachmentReview>;
  stages?: StageSummary[];
  progress: { completed: number; applicable: number; pending: number; optional: number; undetermined: number; needs_review: number; percent: number | null };
}
export type AttachmentReview = { expires_at: number; detected: string[]; not_detected: string[]; conflicts: string[] }
export const pathFor = (id: string, version: string) => '/procedures/' + encodeURIComponent(id) + '/versions/' + encodeURIComponent(version)
export const sessionPath = (id: string) => '/sessions/' + encodeURIComponent(id)
const uploadPrefix = 'postula.upload:'
export const uploadAccess = (path: string) => localStorage.getItem(uploadPrefix + path) ?? undefined
export const saveAnalyzedPdf = (path: string, token: string) => localStorage.setItem(uploadPrefix + path, token)
export const forgetAnalyzedPdf = (path: string) => localStorage.removeItem(uploadPrefix + path)
export function analyzedPdfPaths() {
  return Object.keys(localStorage).filter(key => key.startsWith(uploadPrefix + '/procedures/'))
    .map(key => key.slice(uploadPrefix.length)).reverse()
}

export function closingDate(detail?: Procedure) {
  return detail?.dates.find(({ label }) => /(?:cierre|fecha l[ií]mite|[úu]ltimo d[ií]a).*(?:postul|inscri|solicitud)/i.test(label))
    ?? detail?.dates.find(({ label }) => /^(?:cierre|fecha l[ií]mite)$/i.test(label.trim()))
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, token?: string): Promise<T> {
  const pdf = body instanceof File
  const response = await fetch(base + path, {
    method, headers: { ...(body !== undefined && { 'Content-Type': pdf ? 'application/pdf' : 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }) },
    ...(body !== undefined && { body: pdf ? body : JSON.stringify(body) }),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new ApiError(result?.error?.message || 'No pudimos conectar. Intenta nuevamente.', response.status)
  }
  return response.status === 204 ? undefined as T : response.json()
}

export function sourceURL(url: string, page?: number) {
  const absolute = new URL(url, base)
  if (page) absolute.hash = 'page=' + page
  return absolute.href
}

import { api, sessionPath, type Session } from './api'

const legacyKey = 'postula.session'
const prefix = 'postula.session:'

export type SavedApplication = {
  id: string
  token: string
  path?: string
  title?: string
  deadline?: string
  savedAt?: number
}

function read(key: string): SavedApplication | null {
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? 'null')
    return typeof entry?.id === 'string' && typeof entry.token === 'string' ? entry : null
  } catch { return null }
}

export function savedApplications() {
  const entries = Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(read)
  const legacy = read(legacyKey)
  if (legacy && !entries.some(entry => entry?.id === legacy.id)) entries.push(legacy)
  return entries.filter((entry): entry is SavedApplication => entry !== null)
    .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
}

export function saveApplication(entry: SavedApplication) {
  localStorage.setItem(prefix + entry.id, JSON.stringify(entry))
  if (read(legacyKey)?.id === entry.id) localStorage.removeItem(legacyKey)
}

export function forgetApplication(id: string) {
  localStorage.removeItem(prefix + id)
  if (read(legacyKey)?.id === id) localStorage.removeItem(legacyKey)
}

export function applicationQuery(entry: SavedApplication) {
  return {
    queryKey: ['session', entry.id],
    queryFn: () => api<Session>(sessionPath(entry.id), 'GET', undefined, entry.token),
  }
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { savedApplications } from './savedApplications'

const prefix = 'postula.reminder:'
const reminderChange = 'postula-reminder-change'
type Reminder = { title: string; date: string; expiresAt: number; dismissed?: boolean }

function readReminder(id: string): Reminder | null {
  try {
    const item = JSON.parse(localStorage.getItem(prefix + id) ?? 'null')
    return typeof item?.title === 'string' && /^\d{8}$/.test(item.date)
      && typeof item.expiresAt === 'number' ? item : null
  } catch { return null }
}

function writeReminder(id: string, reminder?: Reminder) {
  if (reminder) localStorage.setItem(prefix + id, JSON.stringify(reminder))
  else localStorage.removeItem(prefix + id)
  window.dispatchEvent(new Event(reminderChange))
}

export function forgetReminder(id: string) {
  writeReminder(id)
}

function localDate(value: string, offset = 0) {
  return new Date(Number(value.slice(0, 4)), Number(value.slice(4, 6)) - 1, Number(value.slice(6, 8)) + offset)
}

export function reminderIsDue(item: Reminder, now: Date) {
  return !item.dismissed && item.expiresAt * 1000 > now.getTime()
    && now >= localDate(item.date, -1) && now < localDate(item.date, 1)
}

function dueReminders(now = new Date()) {
  return savedApplications().flatMap(({ id }) => {
    const item = readReminder(id)
    if (!item || !reminderIsDue(item, now)) return []
    return [{ id, item }]
  })
}

export function DueReminders() {
  const [due, setDue] = useState(dueReminders)
  useEffect(() => {
    const refresh = () => setDue(dueReminders())
    const interval = window.setInterval(refresh, 30_000)
    window.addEventListener(reminderChange, refresh)
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener(reminderChange, refresh)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  if (!due.length) return null
  return <section className="site-frame space-y-2 py-2" aria-label="Recordatorios de cierre" aria-live="polite">
    {due.map(({ id, item }) => <div key={id} className="notice flex-wrap">
      <Bell aria-hidden />
      <p className="min-w-0 flex-1">Se acerca el cierre de <strong>{item.title}</strong> el {localDate(item.date).toLocaleDateString('es-PE', { dateStyle: 'long' })}.</p>
      <Link className="action" to={`/postulacion/${encodeURIComponent(id)}/resumen`}>Ver resumen</Link>
      <button className="action" type="button" onClick={() => writeReminder(id, { ...item, dismissed: true })}>Cerrar aviso</button>
    </div>)}
  </section>
}

export function ReminderOptIn({ id, title, date, expiresAt }: {
  id: string; title: string; date: string; expiresAt: number
}) {
  const [enabled, setEnabled] = useState(() => readReminder(id)?.date === date)
  const [error, setError] = useState('')
  return <div className="space-y-1">
    <label className="flex items-start gap-2 font-semibold text-ink">
      <input type="checkbox" className="mt-1" checked={enabled} onChange={event => {
        const enabled = event.currentTarget.checked
        setError('')
        try {
          writeReminder(id, enabled ? { title, date, expiresAt } : undefined)
          setEnabled(enabled)
        } catch { setError('No pudimos guardar tu preferencia en este navegador.') }
      }} />
      Avisarme del cierre en PostulaSinBarreras
    </label>
    <p className="text-sm text-muted">Verás un aviso desde el día anterior al abrir la plataforma en este navegador, mientras tu sesión esté vigente.</p>
    {error && <p className="text-sm text-danger" role="alert">{error}</p>}
  </div>
}

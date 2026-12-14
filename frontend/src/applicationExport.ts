import { closingDate, stageLabels, type Procedure, type Session } from './api'

export function applicationSummary(procedure: Procedure, session: Session) {
  const deadline = closingDate(procedure)
  const lines = [
    'PostulaSinBarreras · Resumen de preparación',
    procedure.title,
    ...(deadline ? [`Cierre de postulaciones el ${deadline.literal}`] : []),
    ...(session.stages ? session.stages.map(stage => stage.locked
      ? `${stageLabels[stage.id]}: pendiente de confirmación oficial`
      : `${stageLabels[stage.id]}: ${stage.progress.completed} de ${stage.progress.applicable} requisitos preparados`)
      : [`Avance: ${session.progress.completed} de ${session.progress.applicable} requisitos preparados`]),
    '',
  ]
  for (const item of session.route) {
    if (item.applicability === 'NOT_APPLICABLE') continue
    const state = item.stage_locked ? 'Esperando pase oficial'
      : item.type === 'INFORMATION' ? 'Informativo'
      : item.completion === 'COMPLETED' ? 'Preparado'
      : item.applicability === 'UNDETERMINED' ? 'Por determinar' : 'Pendiente'
    const review = item.applicability === 'NEEDS_REVIEW' ? ' · Requiere revisar las bases' : ''
    const pages = item.verification_status === 'TEXT_MATCHED' ? [...new Set(item.sources.map(source => source.page))] : []
    lines.push(`- ${item.title} — ${state}${review}${pages.length ? ` · PDF, pág. ${pages.join(', ')}` : ''}`)
  }
  lines.push('', 'Consulta las bases y presenta tu solicitud por los canales de la institución.')
  return lines.join('\n') + '\n'
}

export function calendarDeadline(procedure: Procedure, now = new Date()) {
  const deadline = closingDate(procedure)
  const iso = deadline?.iso
  if (!deadline?.sources.length || !iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const parsed = new Date(iso + 'T00:00:00Z')
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return null
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('-')
  return iso > today ? iso.replaceAll('-', '') : null
}

function calendarText(value: string) {
  return value.replaceAll('\\', '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&')
}

function foldCalendarLine(value: string) {
  const encoder = new TextEncoder()
  let bytes = 0
  let result = ''
  for (const character of value) {
    const size = encoder.encode(character).length
    if (bytes + size > 75) {
      result += '\r\n '
      bytes = 1
    }
    result += character
    bytes += size
  }
  return result
}

export function deadlineReminder(title: string, date: string, uid: string, now = new Date()) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PostulaSinBarreras//ES',
    'BEGIN:VEVENT', `UID:${uid}@postulasinbarreras`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART;VALUE=DATE:${date}`, `SUMMARY:${calendarText('Cierre de postulación · ' + title)}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:La postulación cierra mañana.',
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(foldCalendarLine).join('\r\n')
}

export function downloadText(filename: string, content: string, type: string) {
  downloadFile(filename, new Blob([content], { type }))
}

export function downloadFile(filename: string, content: Blob) {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

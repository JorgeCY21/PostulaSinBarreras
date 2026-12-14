import { describe, expect, it } from 'vitest'
import type { Procedure, Session } from './api'
import { applicationSummary, calendarDeadline, deadlineReminder } from './applicationExport'
import { reminderIsDue } from './ApplicationReminder'

const procedure: Procedure = {
  title: 'Beca de prueba', institution: null, description: null, status: 'READY',
  questions: [], requirements: [], warnings: [],
  dates: [{ label: 'Cierre', iso: '2027-01-15', literal: '15 de enero', sources: [{ page: 1, excerpt: 'Cierre: 15 de enero.' }] }],
}

describe('exportación del resumen', () => {
  it('exporta el avance y el aviso de revisión sin incluir respuestas ni el identificador de sesión', () => {
    const session: Session = {
      session_id: 'session-secret', procedure_id: 'demo', version: 'v1', revision: 0, current_step: null,
      answers: { name: 'private-answer' },
      route: [{
        id: 'R1', title: 'Constancia', type: 'DOCUMENT', simple_instruction: 'Prepara la constancia.',
        sources: [], mandatory: true, applicability: 'NEEDS_REVIEW', verification_status: 'NEEDS_REVIEW', completion: 'COMPLETED',
      }],
      progress: { completed: 1, applicable: 1, pending: 0, optional: 0, undetermined: 0, needs_review: 1, percent: 100 },
    }
    const summary = applicationSummary(procedure, session)
    expect(summary).toContain('Constancia — Preparado · Requiere revisar las bases')
    expect(summary).not.toContain('private-answer')
    expect(summary).not.toContain('session-secret')
  })

  it('muestra el aviso solo durante el día previo y el día de cierre de una sesión vigente', () => {
    const event = { title: 'Beca', date: '20270115', expiresAt: new Date(2027, 0, 17).getTime() / 1000 }
    expect(reminderIsDue(event, new Date(2027, 0, 13))).toBe(false)
    expect(reminderIsDue(event, new Date(2027, 0, 14))).toBe(true)
    expect(reminderIsDue(event, new Date(2027, 0, 15))).toBe(true)
    expect(reminderIsDue(event, new Date(2027, 0, 16))).toBe(false)
    expect(reminderIsDue({ ...event, dismissed: true }, new Date(2027, 0, 14))).toBe(false)
    expect(reminderIsDue({ ...event, expiresAt: 0 }, new Date(2027, 0, 14))).toBe(false)
  })

  it('ofrece el calendario solo para plazos futuros inequívocos con fuente', () => {
    const now = new Date(2027, 0, 10)
    expect(calendarDeadline(procedure, now)).toBe('20270115')
    expect(calendarDeadline(procedure, new Date(2027, 0, 15))).toBeNull()
    expect(calendarDeadline({ ...procedure, dates: [{ ...procedure.dates[0], iso: '2027-02-30' }] }, now)).toBeNull()
    expect(calendarDeadline({ ...procedure, dates: [{ ...procedure.dates[0], sources: [] }] }, now)).toBeNull()
    expect(deadlineReminder('Beca, prueba', '20270115', 'demo', now)).toContain('Beca\\, prueba\r\nBEGIN:VALARM\r\nTRIGGER:-P1D')
  })
})

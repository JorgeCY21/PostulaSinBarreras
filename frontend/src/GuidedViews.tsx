import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2, CircleAlert, CircleHelp, Clock, FileText, Info, ListChecks, MinusCircle, SlidersHorizontal, Undo2 } from 'lucide-react'
import { closingDate, stageLabels, type Condition, type Procedure, type Requirement, type Session, type Stage, type StageSummary } from './api'
import { Source } from './DocumentSource'
import { BasesLinks, WhereToGetDocument } from './DocumentGuidance'
import { InstructionAudio } from './InstructionAudio'
import { RequirementAttachment } from './RequirementAttachment'

const statuses = {
  APPLICABLE: { Icon: Clock, label: 'Pendiente', tone: '' },
  NOT_APPLICABLE: { Icon: MinusCircle, label: 'No aplica', tone: '' },
  UNDETERMINED: { Icon: CircleHelp, label: 'Por determinar', tone: 'pill-caution' },
  NEEDS_REVIEW: { Icon: CircleAlert, label: 'Requiere revisar las bases', tone: 'pill-caution' },
}

function canPrepareRequirement(item: Requirement) {
  return !item.stage_locked && (item.applicability === 'APPLICABLE' || item.applicability === 'NEEDS_REVIEW') && item.type !== 'INFORMATION'
}

export function StageProgress({ stage }: { stage: StageSummary }) {
  const { progress } = stage
  if (stage.locked) return <p className="text-sm font-semibold text-caution">Pendiente de confirmación oficial</p>
  if (progress.percent === null) return <p className="text-sm text-muted">{progress.undetermined ? 'Completa tu perfil para confirmar los requisitos de esta etapa.' : 'Esta etapa no tiene requisitos de preparación pendientes de registrar.'}</p>
  const label = `${progress.completed} de ${progress.applicable} preparados · ${progress.percent}%`
  return <div className="space-y-1" aria-live="polite">
    <p className="text-sm font-semibold">{label}</p>
    <progress className="hero-progress guided-progress" aria-label={stageLabels[stage.id] + ': ' + label} value={progress.percent} max={100} />
    {progress.undetermined > 0 && <p className="text-sm text-muted">Queda por confirmar si algunos requisitos aplican a tu perfil.</p>}
  </div>
}

function InstitutionScope({ item, session }: { item: Requirement; session: Session }) {
  const scope = item.institution_scope
  if (!scope || scope === 'UNSPECIFIED') return null
  const type = scope === 'PUBLIC' ? 'pública' : 'privada'
  const answer = session.answers.institution_type
  const label = item.verification_status !== 'TEXT_MATCHED' ? 'Confirma el tipo de institución en las bases'
    : scope === 'ANY' ? 'Las bases admiten instituciones públicas y privadas'
    : answer && answer !== scope ? `Tu perfil no cumple este requisito: institución ${type}` : `Requiere institución educativa ${type}`
  return <span className="pill pill-caution"><CircleAlert aria-hidden />{label}</span>
}

export function RouteStatus({ item }: { item: Requirement }) {
  if (item.stage_locked && item.applicability !== 'NOT_APPLICABLE') return <span className="pill pill-caution"><Clock aria-hidden />Esperando pase oficial</span>
  if (item.applicability === 'NEEDS_REVIEW' && item.completion === 'COMPLETED') return <>
    <span className="pill pill-positive"><CheckCircle2 aria-hidden />Preparado</span>
    <span className="pill pill-caution"><CircleAlert aria-hidden />Requiere revisar las bases</span>
  </>
  const { Icon, label, tone } = item.applicability === 'APPLICABLE' && item.completion === 'COMPLETED'
    ? { Icon: CheckCircle2, label: 'Completado', tone: 'pill-positive' }
    : item.applicability === 'APPLICABLE' && item.type === 'INFORMATION'
      ? { Icon: Info, label: 'Informativo', tone: '' }
      : statuses[item.applicability]
  return <span className={`pill ${tone}`}><Icon aria-hidden />{label}</span>
}

function RequirementType({ item }: { item: Requirement }) {
  return <span className="pill route-type"><FileText aria-hidden />{item.type === 'INFORMATION' ? 'Información' : !item.mandatory ? 'Opcional' : item.condition ? 'Condicional' : 'Obligatorio'}</span>
}

function conditionFields(condition?: Condition | null): string[] {
  if (!condition) return []
  return 'field' in condition ? [condition.field] : condition.args.flatMap(conditionFields)
}

function ProfilePrompt({ item, session, procedure, root }: { item: Requirement; session: Session; procedure: Procedure; root: string }) {
  if (item.applicability !== 'UNDETERMINED') return null
  const fields = new Set(conditionFields(item.condition))
  if (item.institution_scope === 'PUBLIC' || item.institution_scope === 'PRIVATE') fields.add('institution_type')
  const question = procedure.questions.find(({ id }) => fields.has(id) && (session.answers[id] == null || session.answers[id] === ''))
  return <div className="guided-profile-prompt">
    <p>{question ? `Para aclarar si este requisito aplica, falta responder «${question.label}».` : 'Puedes revisar tu perfil para aclarar si este requisito aplica.'}</p>
    <Link className="action" to={{ pathname: root + '/perfil', search: question ? '?' + new URLSearchParams({ pregunta: question.id }) : '' }}>
      <CircleHelp aria-hidden />{question ? 'Responder esta pregunta' : 'Revisar mi perfil'}
      <span className="sr-only"> para {item.title}</span>
    </Link>
  </div>
}

function GuidedHeading({ context, children, headingRef }: { context: string; children: ReactNode; headingRef?: Ref<HTMLHeadingElement> }) {
  return <div className="guided-heading">
    <p className="eyebrow hero-kicker">{context}</p>
    <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{children}</h1>
  </div>
}

export function GuidedRouteView({ procedure, session, path, root, busy, go, confirmStage, error }: {
  procedure: Procedure; session: Session; path: string; root: string; busy: boolean; go: (step: string) => Promise<boolean>; error: ReactNode
  confirmStage: (stage: Stage, confirmed: boolean) => Promise<boolean>
}) {
  const { progress } = session
  const next = session.route.find(item => canPrepareRequirement(item) && item.mandatory && item.completion !== 'COMPLETED')
  const current = session.route.find(item => item.id === session.current_step && item.applicability !== 'NOT_APPLICABLE')
  const deadline = closingDate(procedure)
  const stages = session.stages ?? [{ id: 'DOCUMENTS' as const, gate: null, locked: false, progress }]
  const scopes = session.route.filter(item => item.verification_status === 'TEXT_MATCHED' && (item.institution_scope === 'PUBLIC' || item.institution_scope === 'PRIVATE'))
  const institutionType = session.answers.institution_type
  const incompatible = institutionType && scopes.some(item => item.institution_scope !== institutionType && item.applicability === 'NOT_APPLICABLE')
  const metrics = [
    [progress.pending, progress.pending === 1 ? 'pendiente' : 'pendientes'],
    [progress.needs_review, progress.needs_review === 1 ? 'requiere revisar las bases' : 'requieren revisar las bases'],
    [progress.optional, progress.optional === 1 ? 'opcional' : 'opcionales'],
  ] as const

  return <section className="guided-page space-y-5">
    <GuidedHeading context={procedure.title}>Mi ruta de <em className="opportunity-accent">postulación</em></GuidedHeading>
    {incompatible ? <p className="notice"><CircleAlert aria-hidden /><strong>Al menos un requisito exige un tipo de institución distinto al de tu perfil. Revisa esa condición antes de postular.</strong></p>
      : scopes.length > 0 && !institutionType ? <div className="notice flex-wrap"><CircleHelp aria-hidden /><p>Las bases especifican el tipo de institución educativa. Confirma tu procedencia para saber qué requisitos aplican.</p><Link className="action" to={root + '/perfil?pregunta=institution_type'}>Indicar mi tipo de institución</Link></div> : null}
    <div className="guided-layout">
      <aside className="guided-aside" aria-label="Avance y plazo de postulación">
        <section className="card advance-panel guided-panel" aria-labelledby="ruta-avance">
          <div className="section-title"><CheckCircle2 aria-hidden /><h2 id="ruta-avance">Tu avance</h2></div>
          <div className="w-full space-y-3">
            {stages.map(stage => <div key={stage.id} className="space-y-1">
              <a className="text-sm font-bold underline" href={`#etapa-${stage.id}`}>{stageLabels[stage.id]}</a>
              <StageProgress stage={stage} />
            </div>)}
            {metrics.some(([value]) => value > 0) && <ul className="flex flex-wrap gap-1.5" role="list">{metrics.filter(([value]) => value > 0).map(([value, label]) => <li key={label} className="pill">{value} {label}</li>)}</ul>}
          </div>
          {current && current.id !== next?.id && <Link className="action" to={`${root}/paso/${encodeURIComponent(current.id)}`}>Retomar último paso <ArrowRight aria-hidden /></Link>}
        </section>
        <section className="card guided-panel" aria-labelledby="ruta-plazo">
          <div className="section-title"><CalendarDays aria-hidden /><h2 id="ruta-plazo">Plazo de cierre</h2></div>
          {deadline ? <><p className="font-semibold">{deadline.literal}</p><Source path={path} references={deadline.sources} compact /></> : <p className="text-sm text-muted">Fecha de cierre no disponible. Confírmala en las bases.</p>}
        </section>
      </aside>
      <div className="grid min-w-0 gap-5">
        {next && <section className="card guided-next" aria-labelledby="ruta-siguiente">
          <div className="space-y-1"><h2 id="ruta-siguiente" className="eyebrow">Siguiente paso</h2><p className="text-lg font-extrabold wrap-anywhere">{next.title}</p></div>
          <button type="button" className="action primary" disabled={busy} onClick={() => void go(next.id)}>Ver guía <ArrowRight aria-hidden /><span className="sr-only"> de {next.title}</span></button>
        </section>}
        {error}
        <section className="min-w-0 space-y-3" aria-labelledby="ruta-requisitos">
          <div className="section-title"><ListChecks aria-hidden /><h2 id="ruta-requisitos">Requisitos</h2></div>
          {stages.map((stage, stageIndex) => <section key={stage.id} id={`etapa-${stage.id}`} className="space-y-3 scroll-mt-5" aria-labelledby={`titulo-etapa-${stage.id}`}>
            <h3 id={`titulo-etapa-${stage.id}`}>{stageIndex + 1}. {stageLabels[stage.id]}</h3>
            {stage.gate && <div className="card space-y-2 p-4">
              <p className="font-semibold">{stage.locked ? 'Confirma el pase oficial para registrar avance en esta etapa.' : 'Registraste que recibiste el pase oficial.'}</p>
              <blockquote className="text-sm text-muted">«{stage.gate.excerpt}» (PDF, pág. {stage.gate.page})</blockquote>
              <button type="button" className="action" disabled={busy} onClick={() => void confirmStage(stage.id, stage.locked)}>
                {stage.locked ? 'Confirmar que la entidad me dio el pase' : 'Deshacer confirmación'}
              </button>
            </div>}
            <ol className="route-timeline" role="list">
            {session.route.filter(item => (item.stage ?? 'DOCUMENTS') === stage.id).map((item, index) => {
              const hasGuide = item.applicability !== 'NOT_APPLICABLE' || Boolean(session.attachments?.[item.id])
              const hasSource = item.verification_status === 'TEXT_MATCHED' && item.sources.length > 0
              return <li key={item.id} className="route-step" aria-current={current?.id === item.id ? 'step' : undefined}>
                <span className="route-number" aria-hidden>{index + 1}</span>
                <article className="card route-card">
                  <div className="min-w-0 space-y-2">
                    <h3 className="text-base font-extrabold wrap-anywhere sm:text-lg">{item.title}</h3>
                    <div className="flex flex-wrap gap-1.5"><RequirementType item={item} /><RouteStatus item={item} /><InstitutionScope item={item} session={session} />{current?.id === item.id && <span className="pill">Último paso consultado</span>}</div>
                  </div>
                  <ProfilePrompt item={item} session={session} procedure={procedure} root={root} />
                  {(hasGuide || hasSource) && <div className="actions">
                    {hasGuide && <button type="button" className="action" disabled={busy} onClick={() => void go(item.id)} aria-label={`Ver guía de ${item.title}`}>Ver guía <ArrowRight aria-hidden /></button>}
                    {hasSource && <Source path={path} references={item.sources} compact />}
                  </div>}
                </article>
              </li>
            })}
            </ol>
          </section>)}
        </section>
        <div className="guided-end">
          <p className="notice"><Info aria-hidden /> Esta guía orienta tu preparación. La institución convocante revisará tu postulación.</p>
          <div className="actions">
            <Link className="action" to={root + '/perfil'}><SlidersHorizontal aria-hidden /> Editar respuestas</Link>
            <Link className={`action${progress.completed > 0 ? ' primary' : ''}`} to={root + '/resumen'}>Ver resumen <ArrowRight aria-hidden /></Link>
          </div>
        </div>
      </div>
    </div>
  </section>
}

export function GuidedStepView({ item, session, procedure, index, steps, id, token, path, root, busy, go, prepare, error }: {
  item: Requirement; session: Session; procedure: Procedure; index: number; steps: Requirement[]; id: string; token: string; path: string; root: string; busy: boolean;
  go: (step: string) => Promise<boolean>; prepare: (complete: boolean) => Promise<boolean>; error: ReactNode
}) {
  const [confirmation, setConfirmation] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const verified = item.verification_status === 'TEXT_MATCHED' && item.sources.length > 0
  const prepared = item.completion === 'COMPLETED'
  const canPrepare = canPrepareRequirement(item)
  const stage = item.stage ?? 'DOCUMENTS'
  const stageSteps = steps.filter(step => (step.stage ?? 'DOCUMENTS') === stage)
  const stageIndex = stageSteps.findIndex(step => step.id === item.id)
  const position = `${stageLabels[stage]} · Paso ${stageIndex + 1} de ${stageSteps.length}`
  const previous = steps[index - 1]
  const next = steps[index + 1]
  const title = item.title.trim()
  const accentStart = title.lastIndexOf(' ') + 1

  useEffect(() => {
    const frame = requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [])

  async function updatePreparation() {
    setConfirmation('')
    if (await prepare(!prepared)) setConfirmation(prepared ? 'El requisito volvió a estar pendiente.' : 'Requisito marcado como preparado.')
  }

  return <div className="guided-page guided-step-page space-y-4">
    <Link className="back-link" to={root + '/ruta'}><ArrowLeft aria-hidden /> Volver a mi ruta</Link>
    <GuidedHeading context={procedure.title} headingRef={heading}>{title.slice(0, accentStart)}<em className="opportunity-accent">{title.slice(accentStart)}</em></GuidedHeading>
    <div className="guided-step-layout">
      <section className="card guided-panel guided-instruction" aria-labelledby="paso-instrucciones" aria-current="step">
        <div className="guided-position">
          <label htmlFor="posicion-ruta"><ListChecks aria-hidden className="size-4 shrink-0" />{position}</label>
          <progress id="posicion-ruta" className="hero-progress guided-progress" value={stageIndex + 1} max={stageSteps.length} />
        </div>
        <div className="flex flex-wrap gap-2"><RequirementType item={item} /><RouteStatus item={item} /><InstitutionScope item={item} session={session} /></div>
        {item.stage_locked && <p className="notice"><Clock aria-hidden /> Revisa este paso y confirma el pase oficial desde tu ruta para registrar el avance.</p>}
        <div className="guided-instructions-copy">
          <p className="eyebrow">{session.procedure_id === 'beca-horizonte' ? 'Explicación de ejemplo' : 'Explicación generada por IA'}</p>
          <h2 id="paso-instrucciones">{item.steps?.length ? 'Cómo hacerlo paso a paso' : 'Qué necesitas hacer'}</h2>
          <p>{item.simple_instruction}</p>
          {!!item.steps?.length && <ol className="guided-instructions-list" role="list">
            {item.steps.map((instruction, n) => <li key={n}><span aria-hidden>{n + 1}</span><p>{instruction}</p></li>)}
          </ol>}
          <details className="border-t border-line pt-3">
            <summary className="cursor-pointer font-semibold text-accent">Explícame este requisito</summary>
            {verified ? <div className="mt-2 space-y-2">
              <p>Compara lo que estás preparando con el texto de las bases. Revisa si el fragmento indica a quién aplica o qué documento debes presentar.</p>
              <ul className="space-y-2">
                {item.sources.map(({ page, excerpt }) => <li key={page + excerpt}><blockquote className="border-s-2 border-accent/40 ps-3">«{excerpt}» <cite className="text-sm not-italic">(PDF, pág. {page})</cite></blockquote></li>)}
              </ul>
            </div> : <p className="mt-2">Confirma este requisito en las bases originales. La guía aún no tiene una cita verificada para ampliar la explicación.</p>}
          </details>
        </div>
        {!!item.key_details?.length && <div className="w-full space-y-2 rounded-xl border border-line p-4">
          <h2>Detalles importantes de las bases</h2>
          <ul className="space-y-2 text-sm">{item.key_details.map(({ label, source }) => <li key={label + source.page + source.excerpt}>
            <strong>{label}: {source.excerpt}</strong> <span className="text-muted">(PDF, pág. {source.page})</span>
          </li>)}</ul>
        </div>}
        <ProfilePrompt item={item} session={session} procedure={procedure} root={root} />
        {item.type === 'DOCUMENT' && <WhereToGetDocument item={item} />}
        <BasesLinks path={path} pages={item.sources.map(source => source.page)} />
        <InstructionAudio id={id} token={token} item={item} />
        {item.type === 'DOCUMENT' && (canPrepare || session.attachments?.[item.id]) &&
          <RequirementAttachment session={session} requirementId={item.id} token={token} canAttach={canPrepare} />}
      </section>
      <aside className="card guided-panel guided-source" aria-labelledby="fuente-original">
        <div className="section-title"><FileText aria-hidden /><h2 id="fuente-original">Fuente original</h2></div>
        {verified ? <p className="pill pill-positive"><CheckCircle2 aria-hidden />Cita verificada</p> : <p className="pill pill-caution"><CircleAlert aria-hidden />Cita sin verificar</p>}
        {!verified && <p className="text-sm text-muted">No hay una página verificada para este requisito. Puedes contrastarlo en las bases originales.</p>}
        <Source path={path} references={verified ? item.sources : []} />
      </aside>
      <div className="guided-completion space-y-2">
        {canPrepare && <p className="text-sm font-medium text-ink">{item.applicability === 'NEEDS_REVIEW'
          ? 'Confirma este requisito en las bases oficiales. Puedes marcar lo que ya preparaste.'
          : 'Tu marca registra lo que preparaste. La institución revisará tu postulación.'}</p>}
        <p className="text-sm font-semibold text-accent-strong" role="status">{confirmation}</p>
        {error}
      </div>
      <nav className="guided-step-actions" aria-label="Navegación entre pasos">
        {previous ? <button type="button" className="action" disabled={busy} onClick={() => void go(previous.id)}><ArrowLeft aria-hidden /> Anterior</button> :
          <Link className="action" to={root + '/ruta'} aria-label="Anterior: volver a mi ruta"><ArrowLeft aria-hidden /> Anterior</Link>}
        {canPrepare && <button type="button" className={`action ${prepared ? 'guided-prepared' : 'primary'}`} disabled={busy} onClick={() => void updatePreparation()}>
          {prepared ? <><CheckCircle2 className="guided-check" aria-hidden /> Preparado <span className="underline">Deshacer</span><Undo2 aria-hidden /></> : <><CheckCircle2 aria-hidden /> Marcar como preparado</>}
        </button>}
        {next ? <button type="button" className="action" disabled={busy} onClick={() => void go(next.id)}>Siguiente <ArrowRight aria-hidden /></button> :
          <Link className="action" to={root + '/resumen'} aria-label="Siguiente: ver resumen">Siguiente <ArrowRight aria-hidden /></Link>}
      </nav>
    </div>
  </div>
}

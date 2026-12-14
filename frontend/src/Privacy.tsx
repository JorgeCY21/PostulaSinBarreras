import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Clock, FileWarning, Info, ListChecks, LockKeyhole, ScanText, Trash2 } from 'lucide-react'

const sessionDays = 30
const uploadDays = 7
const summary = [
  { Icon: ListChecks, title: 'Guardamos tu avance', text: 'Puedes retomar donde te quedaste.' },
  { Icon: FileWarning, title: 'Evita datos personales', text: 'Para analizar bases, usa el PDF público de la convocatoria.' },
  { Icon: LockKeyhole, title: 'Tú controlas tu sesión', text: 'Puedes eliminarla desde el resumen de tu postulación.' },
]

export default function Privacy({ savedSessionId }: { savedSessionId?: string }) {
  const sections = [
    { Icon: ListChecks, id: 'datos-guardados', title: 'Lo que guardamos', text: 'Guardamos tus respuestas del perfil, el paso actual y el avance para que puedas retomar tu ruta. Este navegador conserva un identificador de acceso que te permite volver a tu sesión.' },
    { Icon: FileWarning, id: 'datos-personales', title: 'Lo que no te pedimos', text: 'Para usar la guía, evita ingresar datos personales. Si subes un PDF, usa las bases públicas de la convocatoria y deja fuera tu DNI, expedientes y otros documentos personales.' },
    { Icon: ScanText, id: 'uso-ia', title: 'Cómo usamos la IA', text: 'El análisis de bases usa inteligencia artificial para ayudarte a entender los requisitos. La explicación generada se distingue de la fuente original, que puedes consultar para confirmar qué piden las bases.' },
    { Icon: Clock, id: 'plazos-privacidad', title: 'Cuándo vence el acceso', text: `La sesión vence automáticamente: por defecto, a los ${sessionDays} días de crearla. El acceso a un PDF que subiste vence a los ${uploadDays} días de la carga. Si inicias una sesión a partir de ese PDF, vence a más tardar cuando vence la carga.` },
    { Icon: Trash2, id: 'eliminar-sesion', title: 'Cómo eliminar tu sesión', text: 'En el resumen de tu postulación encontrarás «Eliminar sesión». Si compartes este dispositivo, elimínala cuando termines de usar la guía.' },
    { Icon: Info, id: 'sobre-demo', title: 'Sobre esta demo', text: 'Las convocatorias de ejemplo son ficticias. Esta herramienta te orienta para preparar tu postulación; la institución convocante toma la decisión oficial.' },
  ]

  return <div className="privacy-page">
    <header className="catalog-heading">
      <p className="eyebrow hero-kicker">Privacidad de la demo</p>
      <h1>Tu <em className="opportunity-accent">privacidad,</em> en simple</h1>
      <p className="lead text-ink">Conoce qué datos usa la guía, cuándo vence el acceso y cómo eliminar tu sesión.</p>
    </header>

    <section className="card privacy-summary" aria-labelledby="privacidad-resumen">
      <h2 id="privacidad-resumen">En resumen</h2>
      <ul className="privacy-summary-list" role="list">
        {summary.map(({ Icon, title, text }) => <li key={title}>
          <span className="catalog-icon"><Icon aria-hidden /></span>
          <div><p className="font-bold text-ink">{title}</p><p className="text-sm text-muted">{text}</p></div>
        </li>)}
      </ul>
    </section>

    <section className="space-y-3" aria-labelledby="privacidad-detalles">
      <h2 id="privacidad-detalles">Tus datos y tu sesión</h2>
      <div className="privacy-details">
        {sections.map(({ Icon, id, title, text }) => <section className="card privacy-detail" key={id} aria-labelledby={id}>
          <div className="section-title"><Icon aria-hidden /><h3 id={id} className="text-base font-bold sm:text-lg">{title}</h3></div>
          <p className="max-w-[56ch] text-sm text-muted sm:text-base">{text}</p>
          {id === 'eliminar-sesion' && savedSessionId && <Link className="action" to={`/postulacion/${encodeURIComponent(savedSessionId)}/resumen`}>Ir al resumen de mi sesión <ArrowRight aria-hidden /></Link>}
        </section>)}
      </div>
    </section>

    <nav className="actions border-t border-line pt-4" aria-label="Continuar desde Privacidad">
      <Link className="action primary" to="/"><ArrowLeft aria-hidden /> Volver al inicio</Link>
      <Link className="action" to="/convocatorias"><BookOpen aria-hidden /> Ver convocatorias</Link>
    </nav>
  </div>
}

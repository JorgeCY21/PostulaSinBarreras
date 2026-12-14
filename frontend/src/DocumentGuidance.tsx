import { useQuery } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { api, uploadAccess, type Requirement } from './api'

type PdfLink = { url: string; page: number }

export function BasesLinks({ path, pages }: { path: string; pages?: number[] }) {
  const { data, isError, refetch } = useQuery({
    queryKey: [path, 'source-links'],
    queryFn: () => api<{ links: PdfLink[] }>(path + '/source-links', 'GET', undefined, uploadAccess(path)),
    staleTime: 15 * 60 * 1000,
    enabled: pages === undefined || pages.length > 0,
  })
  const links = [...new Map(data?.links.filter(item => !pages || pages.includes(item.page))
    .map(item => [item.url, item])).values()]
  if (isError) return <button className="action" type="button" onClick={() => void refetch()}>Volver a buscar enlaces en las bases</button>
  if (!links.length) return null
  return <details open className="w-full space-y-2">
    <summary className="cursor-pointer font-semibold text-accent">{pages ? 'Enlaces de las páginas citadas' : 'Enlaces incluidos en las bases'}</summary>
    <ul className="space-y-2">
      {links.map(({ url, page }) => <li key={url} className="flex flex-wrap items-center gap-x-2">
        <a className="font-semibold underline wrap-anywhere" href={url} target="_blank" rel="noreferrer">{/postulante|postulacion/i.test(url) ? `Portal de postulación · ${new URL(url).hostname}` : url} <ExternalLink className="inline size-3.5" aria-hidden /></a>
        <span className="text-xs text-muted">PDF, pág. {page}</span>
      </li>)}
    </ul>
  </details>
}

const resources = [
  {
    match: /\bsisfoh\b|clasificacion socioeconomica/,
    actions: [
      { label: 'Consultar y descargar la constancia · OFIS', url: 'https://www.gob.pe/institucion/ofis/pages/81970-consultar-la-clasificacion-socioeconomica-cse-de-tu-hogar' },
      { label: 'Solicitar la clasificación de tu hogar · OFIS', url: 'https://www.gob.pe/114832-organismo-de-focalizacion-e-informacion-social-ofis' },
    ],
    steps: ['Abre la consulta del OFIS e ingresa los datos que te pida el servicio.', 'Revisa la vigencia y descarga la constancia si está disponible.', 'Si tu hogar aún no tiene clasificación, consulta cómo solicitarla en la Unidad Local de Empadronamiento de tu municipalidad.'],
  },
  {
    match: /antecedentes (?:penales|policiales|judiciales)/,
    actions: [
      { label: 'Elegir el certificado de antecedentes · Gob.pe', url: 'https://www.gob.pe/es/33567-obtener-antecedentes-policiales-judiciales-y-penales' },
    ],
    steps: ['Identifica si las bases piden antecedentes penales, judiciales o policiales.', 'Abre la guía oficial y selecciona el trámite correspondiente.', 'Revisa los requisitos del servicio y conserva el certificado que te emita la entidad.'],
  },
  {
    match: /(?:acta|partida) de (?:nacimiento|matrimonio|defuncion)/,
    actions: [
      { label: 'Solicitar copia certificada del acta · Reniec', url: 'https://www.gob.pe/434-solicitar-copia-certificada-de-partida-de-nacimiento-matrimonio-o-defuncion' },
    ],
    steps: ['Abre el trámite de Reniec y confirma qué tipo de acta te piden las bases.', 'Comprueba que el acta esté disponible para el trámite en línea y sigue el procedimiento que indique Reniec.'],
  },
  {
    match: /constancia de inscripcion.{0,35}(?:sunedu|diploma|grado|titulo)|(?:grado|titulo|diploma).{0,28}inscrit[oa].{0,12}sunedu/,
    actions: [
      { label: 'Solicitar constancia de inscripción de diplomas · Sunedu', url: 'https://www.gob.pe/488' },
    ],
    steps: ['Abre el trámite oficial y verifica qué grado o título te pide la convocatoria.', 'Inicia la solicitud en Sunedu en Línea y sigue las indicaciones del servicio.'],
  },
]

export function WhereToGetDocument({ item }: { item: Requirement }) {
  const description = [item.title, ...item.sources.map(source => source.excerpt)].join(' ')
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const matching = resources.filter(resource => resource.match.test(description))
  const academic = /constancia (?:de )?(?:matricula|egreso|estudios|tercio)|certificado de estudios|tercio superior/.test(description)
  return <section className="w-full space-y-2 border-t border-line pt-4" aria-labelledby="obtener-documento">
    <h2 id="obtener-documento">Dónde obtener este documento</h2>
    {matching.length ? matching.map(resource => <div key={resource.actions[0].url} className="space-y-2">
      <ol className="list-decimal space-y-1 ps-5 text-sm">{resource.steps.map(step => <li key={step}>{step}</li>)}</ol>
      <ul className="space-y-1">{resource.actions.map(action => <li key={action.url}>
        <a className="font-semibold underline" href={action.url} target="_blank" rel="noreferrer">{action.label} <ExternalLink className="inline size-3.5" aria-hidden /></a>
      </li>)}</ul>
      <p className="text-sm text-muted">Compara el documento obtenido con el formato y la vigencia que piden las bases.</p>
    </div>) : academic ? <ol className="list-decimal space-y-1 ps-5 text-sm">
      <li>Consulta el portal de tu centro de estudios o pregunta en su oficina de registros académicos.</li>
      <li>Solicita «{item.title}» y confirma el periodo, las firmas o el formato que exige la convocatoria.</li>
    </ol> : <ol className="list-decimal space-y-1 ps-5 text-sm">
      <li>Revisa si las bases nombran a la entidad que emite «{item.title}» o incluyen un formato en los anexos.</li>
      <li>Si necesitas solicitarlo, busca el nombre exacto del documento en el portal de esa entidad. Para trámites del Estado peruano, puedes <a className="font-semibold underline" href={`https://www.gob.pe/busquedas?term=${encodeURIComponent(item.title.slice(0, 120))}`} target="_blank" rel="noreferrer">buscar este documento en Gob.pe</a>.</li>
    </ol>}
  </section>
}

# API REST v1

## Carga de visitantes

- `POST /api/v1/public-uploads` acepta el PDF como cuerpo binario con `Content-Type: application/pdf`. Máximo 2 MiB. Devuelve `202` y un token privado. La cuota compartida es de 20 cargas por día UTC.
- `GET /api/v1/public-uploads/current` consulta el estado con el token Bearer. En estado READY devuelve el procedimiento y la versión. Usa el mismo token para consultar el procedimiento, abrir su fuente y crear una sesión de preparación.
- Una carga de visitante queda fuera del catálogo público. El acceso y las sesiones privadas caducan a los siete días. El bucket aplica reglas de ciclo de vida a los PDF y procedimientos privados.

La API local usa /api/v1. FastAPI sirve documentación interactiva en /docs y el repositorio incluye la exportación OpenAPI. Las operaciones sobre una sesión requieren Authorization Bearer y las mutaciones incluyen la última revisión recibida. Tras un 409 recupera el último estado confirmado antes de reintentar.

El catálogo público solo expone procedimientos publicados en AWS. Cada procedimiento se consulta por ID y versión. Para una cita usa el endpoint source y añade el fragmento de página al PDF. El audio acepta exclusivamente el ID de un requisito del procedimiento asociado a la sesión. El modo local indica indisponibilidad de Polly.

## Ruta por etapas

- La sesión devuelve `stages` con el orden de la ruta, avance por etapa, estado de espera y, cuando existe, la cita de la condición de pase. Las etapas pueden incluir inscripción, revisión documental, examen, entrevista y resultados.
- `PATCH /api/v1/sessions/{session_id}/stages/{stage}` recibe `revision` y `confirmed`. Registra o deshace la confirmación del postulante de haber recibido el pase oficial. Una etapa en espera se puede consultar y bloquea las marcas de preparación.
- `institution_scope` distingue el requisito de institución pública, privada, ambas explícitamente admitidas o alcance sin especificar. Cuando existe una restricción con evidencia textual, la pregunta `institution_type` permite evaluar si aplica al perfil.
- `key_details` contiene detalles con su cita y página. Se conservan, por ejemplo, la sede, la puerta, los materiales y los criterios de evaluación que coincidan con el texto de las bases.
- Los procedimientos anteriores conservan su sesión y preparación. La clasificación de etapas usa los títulos existentes cuando el procedimiento carece de etapa estructurada. Para recuperar detalles, condiciones o pases omitidos en el análisis anterior, se puede volver a subir el PDF.

`GET /api/v1/procedures/{procedure_id}/versions/{version}/source-links` devuelve enlaces web incluidos en el texto o en anotaciones del PDF, con el número de página. Para las bases privadas se exige el mismo token de carga que para abrir la fuente. La API no visita las direcciones del PDF.

La ingestión de operador se gestiona con la CLI IAM de [despliegue](DEPLOYMENT.md).

## Adjuntos privados de una sesión

La ruta base es `/api/v1/sessions/{session_id}/requirements/{rid}/attachment`. Las tres operaciones requieren el token Bearer de la sesión.

- `PUT ?revision=N&consent=true` adjunta o reemplaza un PDF de hasta 2 MiB con texto seleccionable en un requisito de documento. Envía el archivo como cuerpo binario con `Content-Type: application/pdf`. La respuesta incluye los nombres de los campos detectados, los que requieren comprobarse y las etiquetas con valores distintos. La revisión se basa en campos declarados con evidencia contrastada.
- `GET` descarga el PDF con autenticación y sin caché. El acceso vence al expirar la sesión o en siete días, lo que ocurra primero.
- `DELETE ?revision=N` desvincula el PDF y solicita su borrado. Borrar la sesión también solicita el borrado de sus adjuntos. En AWS, la regla de ciclo de vida elimina copias residuales.

Cada sesión admite hasta diez adjuntos activos, uno por requisito. La carga de adjuntos usa rutas privadas y conserva las etiquetas de la revisión sin almacenar los valores extraídos en los metadatos.

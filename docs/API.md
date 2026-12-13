# API REST v1

## Carga de visitantes

- `POST /api/v1/public-uploads` acepta el PDF como cuerpo binario con `Content-Type: application/pdf`. Máximo 2 MiB. Devuelve `202` y un token privado. La cuota compartida es de 20 cargas por día UTC.
- `GET /api/v1/public-uploads/current` consulta el estado con el token Bearer. En estado READY devuelve el procedimiento y la versión. Usa el mismo token para consultar el procedimiento, abrir su fuente y crear una sesión de preparación.
- Una carga de visitante queda fuera del catálogo público. El acceso y las sesiones privadas caducan a los siete días. El bucket aplica reglas de ciclo de vida a los PDF y procedimientos privados.

La API local usa /api/v1. FastAPI sirve documentación interactiva en /docs y el repositorio incluye la exportación OpenAPI. Las operaciones sobre una sesión requieren Authorization Bearer y las mutaciones incluyen la última revisión recibida. Tras un 409 recupera el último estado confirmado antes de reintentar.

El catálogo público solo expone procedimientos publicados en AWS. Cada procedimiento se consulta por ID y versión. Para una cita usa el endpoint source y añade el fragmento de página al PDF. El audio acepta exclusivamente el ID de un requisito del procedimiento asociado a la sesión. El modo local indica indisponibilidad de Polly.

La ingestión y el estado de trabajos se gestionan con la CLI IAM documentada en DEPLOYMENT.md. Los endpoints de operador propuestos en la especificación permanecen pendientes. No hay carga pública.

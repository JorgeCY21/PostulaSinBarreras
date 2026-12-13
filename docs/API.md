# API REST v1

La API local usa /api/v1. FastAPI sirve documentación interactiva en /docs y el repositorio incluye la exportación OpenAPI. Las operaciones sobre una sesión requieren Authorization Bearer y las mutaciones incluyen la última revisión recibida. Tras un 409 recupera el último estado confirmado antes de reintentar.

El catálogo público solo expone procedimientos publicados en AWS. Cada procedimiento se consulta por ID y versión. Para una cita usa el endpoint source y añade el fragmento de página al PDF. El audio acepta exclusivamente el ID de un requisito del procedimiento asociado a la sesión. El modo local indica indisponibilidad de Polly.

La ingestión y el estado de trabajos se gestionan con la CLI IAM documentada en DEPLOYMENT.md. Los endpoints de operador propuestos en la especificación permanecen pendientes. No hay carga pública.

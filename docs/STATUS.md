# Estado de PostulaSinBarreras

**Última revisión · 14 de diciembre de 2026**

**MVP publicado en AWS · Entrega de la hackathon pendiente de confirmar**

[Demo pública](https://main.d1zxgkoobc3fyw.amplifyapp.com/) · [Checklist de entrega](CHECKLIST_ENTREGA.md) · [Guion del video](DEMO.md)

## Producto

- [x] **Catálogo y carga de bases.** Se puede abrir Beca Horizonte o subir un PDF público sin crear una cuenta. El análisis muestra sus estados, desde en cola hasta listo o con error.
- [x] **Análisis con evidencia.** El backend extrae texto por página, valida la salida de Bedrock y contrasta las citas. Los requisitos con evidencia pendiente conservan el aviso para revisar las bases.
- [x] **Perfil y ruta personalizada.** Beca Horizonte genera rutas distintas para una persona matriculada y una egresada. Cambiar el perfil recalcula los requisitos mediante reglas.
- [x] **Guía paso a paso.** Cada requisito tiene instrucciones y acceso a las bases. El audio de la plataforma tiene control de velocidad.
- [x] **Accesos y trámites documentales.** La demo extrae enlaces escritos y enlaces clicables de las bases con su página original. Cada requisito documental muestra orientación para conseguirlo, con accesos oficiales para trámites reconocidos y alternativas de búsqueda.
- [x] **Ruta por etapas publicada.** Cada etapa tiene su propio avance. Cuando las bases exigen un pase, la etapa queda en espera hasta que el postulante confirma la notificación oficial.
- [x] **Institución educativa y detalles del proceso.** La guía muestra restricciones respaldadas sobre procedencia pública o privada e indicaciones contrastadas como sedes, puertas y criterios de evaluación. Las rutas anteriores conservan su avance y se agrupan usando los títulos existentes.
- [x] **Extracción por etapas en AWS.** El refuerzo que recupera encabezados numerados y condiciones expresas está publicado. La prueba con bases ficticias verificó cuatro etapas, la incompatibilidad de la procedencia privada ante un requisito de institución pública, documentos al 100 % con el examen aún bloqueado y su desbloqueo al confirmar el pase. La extracción también conservó la puerta de ingreso y los criterios de entrevista.
- [x] **Avance y resumen.** Se pueden marcar requisitos como preparados y deshacer la marca. El avance incluye los requisitos obligatorios que requieren revisar las bases y mantiene el aviso de revisión.
- [x] **Mis postulaciones.** Se pueden retomar varias rutas en el mismo navegador. Los PDF analizados quedan disponibles aunque todavía no se haya iniciado una postulación.
- [x] **Mejoras de la guía publicadas.** La demo incluye explicación adicional con la cita, descarga del resumen, recordatorio de calendario para cierres confirmados y dictado opcional en navegadores compatibles.
- [x] **Adjuntos privados y avisos de cierre publicados.** Se probó en AWS la carga de un PDF ficticio, la denegación a un token inválido, la descarga con el mismo contenido y el borrado desde la sesión. El aviso dentro de la app requiere activación y una fecha de cierre confirmada.
- [x] **Accesibilidad implementada.** La interfaz incluye texto grande, alto contraste, controles con foco visible y mensajes de estado.
- [x] **Flujo local con teclado.** Se recorrió Beca Horizonte desde el catálogo hasta el resumen y se comprobó que el avance y la preferencia de recordatorio se conservaron.
- [ ] **Comprobación final de accesibilidad.** Completar las pruebas de móvil, zoom y lectura con un lector de pantalla real.

## AWS y evidencias

- [x] **Despliegue.** Frontend en Amplify Hosting y backend en `us-east-2`, con API Gateway, Lambda, S3, SQS y DynamoDB. En esta revisión, la portada, el catálogo, la carga de PDF y Mis postulaciones respondieron HTTP 200. La API respondió en modo AWS.
- [x] **Bedrock y Polly en AWS.** Beca Horizonte fue procesada y publicada. Se verificaron rutas distintas por perfil, el PDF firmado, un MP3 de Polly y una actualización del avance con una sesión de prueba.
- [x] **Caché por ingesta de operador.** Una segunda carga idéntica devolvió `cache_hit=true` y el mismo procedimiento. Las cargas públicas independientes tienen una clave por trabajo privado.
- [x] **OCR integrado.** Textract recupera texto en páginas sin texto seleccionable. Existe una prueba local de reconstrucción por página con respuestas simuladas.
- [ ] **OCR con un escaneado en la demo.** La carga de un PDF ficticio compuesto por una imagen fue aceptada, pero la prueba no recibió un resultado final dentro del tiempo de espera. Falta comprobar el análisis y las citas de punta a punta.
- [ ] **Mediciones comparativas.** Registrar latencias, llamadas a Bedrock y resultados de una tarea con y sin la guía si se presentarán cifras de impacto u optimización.

## Ingeniería y entrega

- [x] **Repositorio reproducible.** README actualizado, lockfile del frontend, variables de ejemplo, plantilla AWS SAM, contrato OpenAPI y documentación de despliegue.
- [x] **Pruebas locales.** Pasaron 15 pruebas del backend, 8 del frontend, la verificación de tipos y la compilación. Las pruebas cubren el filtro por colegio público, documentos al 100 %, bloqueo del examen, pase oficial y detalle respaldado. Un caso adicional verifica que la estructura de las etapas, la puerta y los criterios de entrevista sobrevivan al guardar la extracción.
- [x] **Corrección del lint de CI.** Se incorporó la configuración de Ruff y se corrigieron los avisos detectados desde la raíz del repositorio.
- [ ] **Confirmar GitHub Actions en la revisión final.** Revisar el resultado del workflow remoto y comprobar que el repositorio y el README abran sin sesión.
- [ ] **Grabar, compartir y entregar el video final.** Las bases piden un video por equipo, con un máximo de cinco minutos. El detalle está en el [checklist de entrega](CHECKLIST_ENTREGA.md).

El envío de recordatorios en segundo plano queda en el backlog del producto.

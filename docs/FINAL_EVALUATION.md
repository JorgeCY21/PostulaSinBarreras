# Evaluación final · PostulaSinBarreras

**Auditoría del 14 de diciembre de 2026 (hora de Perú)** · Repositorio base `b927f98` · Demo AWS en `us-east-2`.

La demo guía a postulantes desde las bases PDF hasta una lista de acciones adaptada a su perfil. Muestra de dónde viene cada instrucción y mantiene el avance por etapa. El caso central para la entrega es una persona que ya preparó todos sus documentos y todavía espera el pase oficial al examen.

- [Demo pública](https://main.d1zxgkoobc3fyw.amplifyapp.com/)
- [Arquitectura en SVG](architecture.svg) · [PNG para diapositivas](architecture.png) · [Fuente Mermaid](architecture.mmd) · [Plantilla AWS SAM](../infrastructure/template.yaml)
- [Mediciones de la demo](evidence/metrics.json) · [Capturas de la interfaz](#evidencias-visuales)

## Alcance de la verificación

**Verificado en la auditoría** indica una respuesta capturada de la demo o una prueba ejecutada en este checkout. **Verificación histórica** identifica evidencia registrada en el repositorio o capturas previas de la demo. **Configurado** indica trazabilidad a código o infraestructura como código. **Pendiente** indica la comprobación que falta.

El frontend publicado sirve `index-D_S1lw55.js`. El build local de `b927f98` produce `index-CAf7nL43.js`. El frontend y el backend se publican por separado. La revisión de despliegue documentó los cambios de etapas y el refuerzo del extractor en AWS. La equivalencia byte a byte de producción con el checkout actual queda pendiente. Tras renovar el perfil `postula`, CloudFormation reportó `UPDATE_COMPLETE`, última actualización el 14 de diciembre a las 13:44:37 (hora de Perú) y 18 recursos con estados completos. Se comprobó la lectura de CloudWatch, el rol del worker y el conteo de la DLQ. La auditoría ejercitó la demo publicada y el checkout local.

## Arquitectura y servicios AWS

![Topología de PostulaSinBarreras en AWS](architecture.svg)

| Servicio | Uso real en el código y configuración | Evidencia y estado |
| --- | --- | --- |
| AWS Amplify Hosting | Alojamiento del SPA y reescritura para sus rutas. Despliegue independiente de SAM. | Verificado por HTTP 200 y nombre del JS publicado. |
| Amazon API Gateway | API HTTP para catálogo, cargas, sesiones, audio y adjuntos. | Verificado por endpoints públicos, incluida respuesta `mode=aws`. |
| AWS Lambda | Una función FastAPI con Mangum y otra para consumir trabajos de PDF. | La función API responde. Verificación del procesamiento en la sección de mediciones. |
| Amazon S3 | PDFs y artefactos privados, adjuntos y audio. Acceso temporal por URL firmada y reglas de expiración. | Descarga firmada y adjuntos verificados históricamente. Pruebas de la auditoría en la sección de mediciones. |
| Amazon SQS | Cola del worker, reintentos y cola de mensajes fallidos tras tres recepciones; integración con Lambda en SAM. | Dos colas y el event source mapping confirmados en el stack. El API aceptó y el worker procesó los PDF digitales. La DLQ reportó 1 mensaje visible y 0 en vuelo en una lectura aproximada. No se atribuyó ese mensaje a una prueba concreta. |
| Amazon DynamoDB | Cuatro tablas para procedimientos, sesiones, trabajos y caché; revisiones de sesión y TTL donde corresponde. | El catálogo y el avance persistente ejercitan el plano de datos. CloudFormation confirmó las cuatro tablas. No se midió volumen de ítems de producción. |
| Amazon Bedrock | Amazon Nova Lite `amazon.nova-lite-v1:0` extrae requisitos e instrucciones para el compilador. | Modelo confirmado en los parámetros del stack y llamadas verificadas en CloudWatch durante los análisis. |
| Amazon Polly | Voz Mia, motor standard. Audio guardado en S3 y entregado por URL firmada. | MP3 verificado históricamente. Repeticiones y descarga medidas en la sección de resultados. |
| Amazon Textract | OCR condicional para páginas sin texto seleccionable. El worker conserva número de página. | Integrado y probado localmente con Textract simulado. **Bloqueado en la demo actual.** CloudTrail registró un `AccessDenied` por denegación explícita de una SCP de AWS Organizations para `StartDocumentTextDetection`. |
| Amazon CloudWatch Logs | Dos grupos de logs con retención configurada de siete días. El worker registra señales de caché y Bedrock. | Ambos grupos existen con siete días de retención. Se leyeron eventos y métricas de invocaciones del worker. |
| AWS IAM | Roles de ejecución del API y el worker. Acceso de operador con identidad AWS. | Dos roles confirmados en CloudFormation y dos políticas inline enumeradas para el worker. La SCP de la organización prevalece sobre el permiso Textract de SAM. |
| AWS CloudFormation | Aprovisionamiento del backend con AWS SAM; stack histórico `postulasinbarreras-demo`. | Stack `UPDATE_COMPLETE` con 18 recursos comprobados por CLI. |

AWS SAM es la herramienta de infraestructura y despliegue. La Lambda de la API guarda la carga y crea el trabajo. El worker lee el PDF, extrae texto con pypdf, pasa por OCR si corresponde y solicita datos estructurados a Bedrock. El compilador valida el esquema, las dependencias y las citas contrastables. La API consulta el resultado y aplica reglas deterministas tras cada cambio de perfil. El historial de convocatorias del navegador convive con sesiones del backend accesibles con token.

## Stack definitivo

| Capa | Tecnologías |
| --- | --- |
| Frontend | React 19, TypeScript 5, Vite 7, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form 7, Zod 4, Lucide. Node.js 24 recomendado para reproducir. |
| API y worker | Python 3.12 en Lambda, FastAPI, Mangum, Pydantic, boto3 y pypdf. Uvicorn y SQLite para desarrollo local. |
| Datos y contrato | DynamoDB, S3, almacenamiento del navegador, contrato OpenAPI y fixtures sintéticos versionados. |
| Entrega y QA | GitHub Actions, Ruff, pytest, Vitest, TypeScript y build Vite, AWS SAM y publicación de frontend en Amplify. |

Las versiones reproducibles están en [el lockfile del frontend](../frontend/package-lock.json) y [las dependencias del backend](../backend/requirements.txt).

## Requerimientos funcionales

| Requisitos | Funcionalidad implementada | Evidencia o alcance |
| --- | --- | --- |
| RF-001–003, 006–013 | Carga y estados de PDF, catálogo, datos básicos, extracción por página, guía y salida estructurada validada. | API de AWS y pruebas de rechazo de PDF y salida inválida. Catálogo de la demo con convocatoria ficticia. |
| RF-004, 027 | Identificación y reutilización en la ingesta de operador. Reutilización de procedimientos del catálogo en sesiones independientes. | Evidencia histórica de dos envíos idénticos con segundo `cache_hit=true` y mismo procedimiento. Las cargas públicas se aíslan por trabajo. Consulta las mediciones de caché e invocaciones abajo. |
| RF-005, 015 | CLI de revisión editorial, citas contrastadas y publicación de versión nueva con versión anterior preservada. | Implementación, con publicación de una corrección en AWS pendiente de comprobación. |
| RF-014 | OCR condicional de páginas sin texto. | Prueba local simulada y resultado de ensayo AWS consignado abajo. |
| RF-016–026 | Preguntas, edición y persistencia del perfil, condiciones tipadas, aplicabilidad, incertidumbre, orden, etapas y confirmación de pase. | Pruebas locales y de AWS. El pase es declarado por el usuario a partir de la notificación oficial. |
| RF-028–034 | Guía por requisito, preparación manual, detalles de sede o criterios de entrevista, explicación y resumen. | Pruebas de AWS y capturas. Los enlaces del PDF se leen del texto o de anotaciones. La orientación documental cubre coincidencias en un registro de fuentes oficiales y enlaces disponibles en las bases. |
| RF-035–040 | Adjuntos privados por paso, consentimiento, extracción de campos, hallazgos preliminares, sustitución y eliminación. | Pruebas locales y verificación histórica de carga, control de acceso, integridad de descarga y borrado en AWS. |
| RF-041–045 | Avance por etapa, pendientes, reanudación, historial local y plazos con respaldo o aviso. | Pruebas de AWS y capturas. El denominador incluye obligatorios aplicables o en revisión que pueden prepararse y excluye informativos e indeterminados. |
| RF-046–047 | Exportación de resumen y avisos de fecha de cierre en la app o por calendario. | Exportación probada en Vitest. Aviso interno comprobado históricamente al recargar. Archivo de calendario exige fecha respaldada y aceptación del usuario. |
| RF-048–052, 055 | Audio, velocidad, tamaño de texto, contraste, teclado y redacción guiada. | Audio y teclado comprobados en la demo. El contraste abajo cubre pares concretos. |
| RF-053–054 | Etiquetas y foco para tecnologías de asistencia; dictado opcional en navegadores compatibles. | Árbol de accesibilidad y navegación por teclado comprobados. Lector de pantalla de escritorio y micrófono pendientes. |
| RF-056–061 | Página, fragmento, bases originales, avisos de incertidumbre y distinción entre guía y texto de fuente. | Pruebas de citas fabricadas y consulta de fuentes; cotejo cuantitativo abajo. |

## Pruebas ejecutadas

- **Backend:** 15 pruebas con pytest, Ruff check aprobado y 15 archivos ya formateados. Incluye condiciones, citas inválidas, tratamiento de enlaces anotados, acceso a carga privada, sesiones, OCR simulado y adjuntos.
- **Frontend:** 8 pruebas en 3 archivos Vitest. TypeScript y build Vite completados. Vite reportó un JS principal de 524,49 kB sin comprimir y 162,23 kB gzip, con advertencia de tamaño.
- Los tiempos de API son observaciones desde una sola estación, con peticiones seriales y conexión HTTP individual. Incluyen red, DNS/TLS cuando corresponda y servicio. El tiempo observado hasta `READY` incluye la espera entre consultas de estado. El caché de operador compara tiempos internos del worker, sin equipararlos al tiempo visible desde el navegador. Las muestras caracterizan el ensayo y quedan pendientes pruebas de carga y medición de percentiles para una población mayor.

### Resultados sobre la demo publicada

| Medición | Resultado |
| --- | --- |
| Acceso y latencia de extremo a extremo | Cinco lecturas seriales por endpoint. Portada mediana **3,69 s** (3,52–4,87), salud **3,89 s** (3,75–5,55), catálogo **4,38 s** (4,16–4,39). Salud HTTP 200 en modo AWS. PDF inválido HTTP 400. |
| Procesamiento digital | Tres análisis privados, todos `READY`, en **15,25–15,30 s** desde el inicio de la carga hasta detectar el resultado. El worker registró **7,72–8,58 s** de compilación. Las bases son sintéticas y cada PDF tiene una sola página. |
| IA en ingesta privada | **6 llamadas a Bedrock registradas en 3 análisis**. Dos llamadas por trabajo, latencias del modelo de 3,49 a 4,89 s e input/output totales de **8.805 / 4.531 tokens**. El primer PDF digital registró 2.935 tokens de entrada y 1.525 de salida. Las llamadas pertenecen a tres ejecuciones separadas del worker, coincidentes con las ventanas de envío. |
| Personalización | Cinco guardados de perfil en la misma sesión, mediana HTTP de 4,13 s (3,81–4,38). Procedencia privada devolvió `NOT_APPLICABLE` para el requisito de institución pública. Procedencia pública devolvió `APPLICABLE`. Las actualizaciones van por Lambda API y el motor de reglas, sin uso de Bedrock en esa ruta. En la ventana entre el análisis de ese PDF y el envío del escaneo no aparecieron invocaciones nuevas del worker. |
| Avance y etapas | Cuatro etapas en orden. Documentos **3/3 preparados (100 %)**. El examen siguió bloqueado tras preparar los documentos y se habilitó al confirmar el pase. La ruta conservó **puerta 3** y los criterios **uso del lenguaje** y **adaptación**. |
| Trazabilidad | Dos cargas de las mismas [bases sintéticas con anotación URL](evidence/bases-auditoria.pdf). Cada salida presentó **6/6 requisitos con cita** y **7/7 fragmentos** coincidentes en la página 1 al normalizar Unicode y espacios. Las dos devolvieron el enlace incluido como anotación del PDF. El PDF descargado por URL firmada coincidió byte a byte en ambos casos. |
| Aislamiento y reutilización pública | Los dos envíos idénticos se asociaron a procedimientos distintos, ambos en `v1`. La consulta de cada procedimiento privado sin token recibió HTTP 404. Esto permite reproducir la política de aislamiento del visitante. |
| Caché de operador | Dos ingestas IAM del mismo PDF sintético para revisión. La primera llegó a `READY` con `cache_hit=false`, **2 llamadas a Bedrock** y **7.180 ms** en el worker. La segunda reutilizó el mismo procedimiento y versión con `cache_hit=true`, **0 llamadas a Bedrock** y **72 ms** en el worker. El contenido de prueba quedó sin publicar. Los tiempos son del worker y excluyen los pasos de carga y cola. |
| Audio | Dos peticiones al mismo paso devolvieron MP3 HTTP 200, **74.806 bytes** y el mismo SHA-256. El código busca por hash de instrucción, motor y voz en S3. Los bytes idénticos confirman la repetibilidad de la respuesta. |
| OCR | Un PDF de solo imagen (55.740 bytes, una página) obtuvo 202 y siguió en `PROCESSING` al terminar 42 consultas (282,73 s). El worker registró `AccessDeniedException`. CloudTrail confirmó denegación explícita de `textract:StartDocumentTextDetection` por una SCP. **OCR no operativo en esta prueba en AWS**. |
| Accesibilidad | Dos controles activados con Espacio en la portada publicada. El texto base pasó de **16 a 20 px**, se aplicó alto contraste y ambos persistieron tras recargar. A 1.265 px de ancho, el documento conservó un ancho de scroll de 1.265 px en los tres estados medidos. En el recorrido histórico por teclado se abrió un paso, se enfocó su encabezado, se marcó con Espacio y se llegó al resumen con **1/2 (50 %)**. |

En los estilos del repositorio, los pares de texto y fondo comprobados dieron **14,57:1** en texto principal sobre papel, **6,55:1** en texto secundario sobre papel, **8,40:1** en el par verde oscuro y lima, **21:1** en texto principal de alto contraste y **17,93:1** en su texto secundario. El cálculo usa luminancia relativa sRGB. La prueba cubre los cinco pares declarados.

[HTTP, etapas y audio](evidence/metrics.json) · [Cotejo de citas y URLs](evidence/traceability.json) · [AWS y CloudWatch](evidence/aws-observations.json)


## Evidencias visuales


Las láminas en PNG 16:9 combinan capturas de la demo pública y una lámina de mediciones. Las capturas son del 14 de diciembre de 2026. Desde este checkout se volvió a comprobar HTTP 200 en Amplify, el mismo bundle frontend identificado en la auditoría y HTTP 200 en la API en modo AWS. Las métricas corresponden a la corrida documentada.

| Imagen para diapositivas | Contenido |
| --- | --- |
| [01 · Catálogo y guía](evidence/diapositivas/01-catalogo-y-guia.png) | Convocatoria disponible e instrucciones con fuente. |
| [02 · Audio y avance](evidence/diapositivas/02-audio-y-avance.png) | Reproductor de audio, velocidad y avance de preparación. |
| [03 · Perfil y continuidad](evidence/diapositivas/03-perfil-y-continuidad.png) | Ruta del perfil estudiante y postulación guardada. |
| [04 · Métricas verificadas](evidence/diapositivas/04-metricas-verificadas.png) | Tiempo observado, caché, citas y confirmación de pase. |

Capturas de la demo pública en la sesión de preparación del video del 14 de diciembre de 2026, con datos de Beca Horizonte, una convocatoria ficticia.

| Evidencia | Qué muestra |
| --- | --- |
| [Catálogo](evidence/catalogo.jpg) | Entrada a una convocatoria procesada. |
| [Perfil estudiante](evidence/estudiante.jpg) y [perfil egresado](evidence/egresado.jpg) | Diferencias en los documentos de la ruta de la misma convocatoria. |
| [Guía](evidence/guia.jpg) | Requisito explicado como acción y consulta de su respaldo. |
| [Audio](evidence/audio.jpg) | Reproductor de la plataforma y control de velocidad. |
| [Avance](evidence/avance.jpg) | Progreso después de preparar un requisito. |
| [Historial](evidence/historial.jpg) | Convocatorias que se pueden retomar en el navegador. |

## Criterios del jurado

| Criterio | Peso | Demostración que sostiene el criterio |
| --- | ---: | --- |
| Impacto tecnológico | 25 % | Comparar estudiante y egresado, abrir la instrucción del documento aplicable y activar su audio. El efecto observable es el cambio de acciones con los mismos términos de referencia. Queda pendiente medir tiempo ahorrado y resultados con usuarios. |
| Innovación | 25 % | Mostrar el proceso por etapas con documentos completos y examen en espera. Abrir la fuente del criterio de evaluación y confirmar el pase oficial para habilitar la siguiente etapa. Enseñar cómo la ruta avisa cuando una condición requiere revisión. |
| Uso de servicios AWS | 35 % | Mostrar el diagrama, lanzar una carga sintética y seguirla hasta el resultado. Explicar el reparto entre API, cola, worker, modelo, almacenamiento, motor de reglas y síntesis. Presentar Textract como integración bloqueada por la política de la cuenta. |
| Software funcional y entregables | 15 % | Abrir la demo, mostrar la guía, reproducir audio, retomar una sesión y enseñar las pruebas. Revisar permisos del video y completar el envío por el formulario de la hackathon. |

## Límites y pendientes para la entrega

- La exactitud de requisitos y enlaces se verificó en casos concretos con bases ficticias. Queda pendiente estimar precisión y cobertura con un conjunto etiquetado de convocatorias reales, tablas complejas y distintos escaneos.
- Identidad anónima mediante tokens e historial local del navegador. La sincronización de historial entre dispositivos y el inicio de sesión quedan fuera del MVP publicado.
- Carga pública de hasta 2 MiB y límites de uso de la demo. Las cargas anónimas independientes se mantienen aisladas a propósito. Los adjuntos personales se revisan de forma preliminar con texto seleccionable.
- Los enlaces de obtención dependen de la información publicada en las bases y del registro de fuentes oficiales. La plataforma orienta y deja la postulación y validación oficial a la entidad.
- El escaneo queda bloqueado por una SCP de AWS Organizations. Habilitar OCR requiere que el administrador autorice esa operación en la organización y que se repita la prueba completa. Mientras tanto, la demostración de análisis utiliza PDF con texto seleccionable.
- Las pruebas de accesibilidad cubren casos acotados. Pendiente lector de pantalla de escritorio, dictado con micrófono y matriz de móvil y zoom. La evidencia disponible no permite certificar conformidad.
- La entrega final del concurso y los permisos del video se comprueban en el formulario o plataforma de publicación correspondiente.

[Especificación funcional](SPECIFICATION.md) · [Estado del proyecto](STATUS.md) · [Operación y despliegue](DEPLOYMENT.md)


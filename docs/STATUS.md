# Estado al 13 de diciembre de 2026

## Despliegue de la demo en Ohio

- CloudFormation terminó la creación de `postulasinbarreras-demo`. Se verificó que la API responde en modo AWS y permite el origen exacto de Amplify.
- Amplify confirmó la publicación manual del frontend. La portada y la ruta directa de convocatorias respondieron con HTTP 200.
- El primer trabajo con el PDF ficticio falló porque Bedrock devolvió definiciones del esquema junto con los datos y no representó correctamente las condiciones. Se cambió el prompt y se incrementó su versión para separar la caché. Una prueba directa posterior con Nova Lite produjo los tres requisitos obligatorios, dos condiciones excluyentes y citas de texto coincidentes.
- El worker actualizado procesó y publicó Beca Horizonte como convocatoria ficticia revisada. La recarga del mismo archivo devolvió `READY`, `cache_hit=true` y el mismo procedimiento `v1`.
- Demo pública: https://main.d1zxgkoobc3fyw.amplifyapp.com/
- La carga sin cuenta está publicada en `/subir-pdf`. Una prueba HTTP en AWS subió el PDF ficticio, verificó las citas procesadas por Bedrock, confirmó que la fuente y el procedimiento requerían el token de la carga y completó el inicio de una ruta privada. El límite es de 2 MiB por archivo y 20 cargas por día UTC.
- La prueba HTTP pública abrió el PDF firmado, confirmó las rutas distintas R1/R2 y R1/R3 según el perfil, descargó el MP3 de Polly y recuperó un avance de 50 % después de marcar un requisito.
- El estado de la plataforma al momento del despliegue reemplaza las observaciones de entorno inicial que aparecen abajo.

| Incremento | Implementación | Evidencia y límites |
|---|---|---|
| Especificación y repositorio | Copia de 590 líneas en docs/SPECIFICATION.md. Repositorio original en main, sin commits y con remoto origin | El intento de preparar el primer commit falló con permiso denegado al crear .git/index.lock. El historial incremental se conserva en un paquete Git separado |
| Compilador y dominio | Gramática cerrada, tres valores, orden topológico, cálculo de progreso, extracción por página y verificación de citas | Pytest ejecutado con 7 casos aprobados |
| API local | Catálogo ficticio, fuente, sesiones SQLite, revisión optimista, progreso, posición y borrado | Flujo verificado con TestClient. Audio AWS se declara no disponible en modo local |
| Interfaz | Catálogo, plazos, perfil, instrucciones, enlaces, preferencias de accesibilidad, progreso y resumen | Código escrito. npm no resolvió registry.npmjs.org (ENOTFOUND). En modo offline no encontró @hookform/resolvers (ENOTCACHED). Build, typecheck, Vitest, lockfile y auditoría visual siguen pendientes |
| AWS | SAM, worker, DynamoDB, S3, cola y DLQ, llamadas de código a Bedrock y Polly, CLI IAM y configuración Amplify | Plantilla leída como YAML. Pendientes validación SAM, credenciales, región, modelo, voz, presupuesto y autorización de creación. Sin recursos creados ni llamadas AWS comprobadas |

## Incidencias corregidas

- El primer intento de materializar el adjunto falló al reservar un directorio. Se recuperó el documento completo por lectura de texto y se conservó el salto de línea final.
- Un nombre de script interfería con el módulo operator de Python. La CLI se renombró a ingest_operator.py y se exportó OpenAPI.
- El artefacto persistido conserva los campos opcionales omitidos para que las condiciones EXISTS se puedan leer sin un operando explícito.

## Pendientes prioritarios

1. Generar y versionar package-lock.json y resolver fallas reales del build. Ejecutar pruebas de navegador y teclado, axe, contraste, zoom al 200% y viewport de 360 px. La UI usa controles nativos y Tailwind. La adopción de shadcn/ui y el lint de frontend con ESLint/Prettier quedan pendientes.
2. Validar Python 3.12, empaquetado SAM y permisos con un perfil autorizado. Probar casos de carga concurrente, errores de cola, recuperación de DLQ y restricciones de objetos.
3. Revisar semánticamente el procedimiento extraído por Bedrock. Verificar la voz Polly y el catálogo en Amplify. Confirmar HTTPS y CORS desde el dominio publicado.
4. Medir reutilización Bedrock, p50/p95, costos y comparación con el baseline. Registrar observaciones de usabilidad con participantes únicamente si se realiza el ensayo.
5. Revisar condiciones de publicación del repositorio y confirmar entrega, integrantes, capturas, video y enlace de demo. OCR, revisión de adjuntos y recordatorios permanecen fuera de este incremento.

## Entorno observado

Git 2.54.0, Node 24.15.0, npm 11.12.1, Python 3.13.15, FastAPI 0.141.1, pypdf 6.21.4, Uvicorn 0.52.1, pytest 8.4.2 y Ruff 0.12.0. AWS CLI y SAM CLI no estaban disponibles en PATH. No se encontró un perfil configurado en la ruta AWS predeterminada.

## Verificación del historial y la API

El paquete Git contiene el historial completo y se puede clonar en una carpeta nueva con `git clone PostulaSinBarreras.bundle PostulaSinBarreras-verificado`. El repositorio original conserva su configuración y su rama sin commits.

Se pasó una prueba HTTP con Uvicorn en un puerto temporal dentro del proceso de verificación. En dos procesos separados, el cliente local recibió timeout al conectar con el servidor de la otra sesión.

La primera clonación de prueba detectó que Git convertía los saltos de línea del PDF a CRLF y rompía sus offsets internos. Se añadió .gitattributes desde el primer commit para preservar los bytes del PDF. El análisis sintáctico de los cuatro archivos TypeScript pasó con esbuild. Quedan pendientes el chequeo de tipos y el build con dependencias.

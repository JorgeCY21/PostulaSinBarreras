# Estado de PostulaSinBarreras

**Última revisión · 14 de diciembre de 2026**

**MVP publicado en AWS · Entrega de la hackathon pendiente de confirmar**

[Demo pública](https://main.d1zxgkoobc3fyw.amplifyapp.com/) · [Checklist de entrega](CHECKLIST_ENTREGA.md) · [Guion del video](DEMO.md)

## Producto

- [x] **Catálogo y carga de bases.** Se puede abrir Beca Horizonte o subir un PDF público sin crear una cuenta. El análisis muestra sus estados, desde en cola hasta listo o con error.
- [x] **Análisis con evidencia.** El backend extrae texto por página, valida la salida de Bedrock y contrasta las citas. Los requisitos con evidencia pendiente conservan el aviso para revisar las bases.
- [x] **Perfil y ruta personalizada.** Beca Horizonte genera rutas distintas para una persona matriculada y una egresada. Cambiar el perfil recalcula los requisitos mediante reglas.
- [x] **Guía paso a paso.** Cada requisito tiene instrucciones y acceso a las bases. El audio de la plataforma tiene control de velocidad.
- [x] **Avance y resumen.** Se pueden marcar requisitos como preparados y deshacer la marca. El avance incluye los requisitos obligatorios que requieren revisar las bases y mantiene el aviso de revisión.
- [x] **Mis postulaciones.** Se pueden retomar varias rutas en el mismo navegador. Los PDF analizados quedan disponibles aunque todavía no se haya iniciado una postulación.
- [x] **Accesibilidad implementada.** La interfaz incluye texto grande, alto contraste, controles con foco visible y mensajes de estado.
- [ ] **Comprobación final de accesibilidad.** Recorrer el flujo completo con teclado y comprobar móvil, zoom y lector de pantalla.

## AWS y evidencias

- [x] **Despliegue.** Frontend en Amplify Hosting y backend en `us-east-2`, con API Gateway, Lambda, S3, SQS y DynamoDB. En esta revisión, la portada, el catálogo, la carga de PDF y Mis postulaciones respondieron HTTP 200. La API respondió en modo AWS.
- [x] **Bedrock y Polly en AWS.** Beca Horizonte fue procesada y publicada. Se verificaron rutas distintas por perfil, el PDF firmado, un MP3 de Polly y una actualización del avance con una sesión de prueba.
- [x] **Caché por ingesta de operador.** Una segunda carga idéntica devolvió `cache_hit=true` y el mismo procedimiento. Las cargas públicas independientes tienen una clave por trabajo privado.
- [x] **OCR integrado.** Textract recupera texto en páginas sin texto seleccionable. Existe una prueba local de reconstrucción por página con respuestas simuladas.
- [ ] **OCR con un escaneado real en la demo.** Verificar de punta a punta que aparezcan requisitos útiles y que sus citas correspondan a las páginas originales.
- [ ] **Mediciones comparativas.** Registrar latencias, llamadas a Bedrock y resultados de una tarea con y sin la guía si se presentarán cifras de impacto u optimización.

## Ingeniería y entrega

- [x] **Repositorio reproducible.** README actualizado, lockfile del frontend, variables de ejemplo, plantilla AWS SAM, contrato OpenAPI y documentación de despliegue.
- [x] **Pruebas locales.** En esta revisión pasaron 10 pruebas del backend, 5 del frontend y la verificación de tipos. La compilación del frontend pasó durante la preparación del despliegue.
- [x] **Corrección del lint de CI.** Se incorporó la configuración de Ruff y se corrigieron los avisos detectados desde la raíz del repositorio.
- [ ] **Confirmar GitHub Actions en la revisión final.** Revisar el resultado del workflow remoto y comprobar que el repositorio y el README abran sin sesión.
- [ ] **Grabar, compartir y entregar el video final.** Las bases piden un video por equipo, con un máximo de cinco minutos. El detalle está en el [checklist de entrega](CHECKLIST_ENTREGA.md).

La prueba de adjuntos personales, la exportación de resúmenes y los recordatorios quedan en el backlog del producto.

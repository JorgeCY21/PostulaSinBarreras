# Checklist de entrega de la hackathon

**PostulaSinBarreras · Reto 3 · Impacto social**

Fecha de revisión · 14 de diciembre de 2026

Lista basada en las páginas 8 y 9 de las bases oficiales. Una casilla vacía indica una tarea pendiente o una evidencia que todavía requiere confirmación. [Estado del proyecto](STATUS.md) · [Guion de 4:40](DEMO.md)

El video final `PostulaSinBarreras_Demo_4m40.mp4` está preparado. Dura **4:40** y reúne capturas de la demo publicada, narración sintética en español y un fragmento real de Amazon Polly. Falta publicar el archivo en un enlace accesible al jurado.

## Impacto tecnológico · 25 %

- [x] La solución aborda una barrera educativa concreta. Ayuda a estudiantes y egresados a entender qué les pide una convocatoria y cómo preparar sus requisitos.
- [x] El producto permite consultar la fuente, escuchar la instrucción, marcar un requisito y retomar el avance.
- [x] El video muestra el caso ficticio Beca Horizonte desde la convocatoria hasta la preparación de un requisito con referencia a la fuente.
- [ ] Si hay tiempo, comparar cuánto tarda una persona en identificar el mismo requisito leyendo las bases y usando la guía. Indicar cómo se midió si se presenta la cifra.

## Innovación · 25 %

- [x] Un mismo PDF se transforma en un procedimiento estructurado y genera rutas distintas mediante un motor de reglas.
- [x] Beca Horizonte permite comparar los perfiles de estudiante matriculado y egresado. El motor recalcula la ruta sin volver a invocar Bedrock.
- [x] El video compara la misma convocatoria para estudiante y egresado y muestra cómo cambia la constancia pedida.
- [ ] Si se presenta la caché, mostrar la evidencia de la segunda ingesta por operador con `cache_hit=true`. Utilizar mediciones verificadas para cualquier cifra de latencia, ahorro o rendimiento.

## Uso de servicios AWS · 35 %

- [x] Demo en Amplify y backend desplegado con API Gateway, Lambda, S3, SQS, DynamoDB y Bedrock.
- [x] Audio de Polly verificado en la demo. El README documenta la función de cada servicio.
- [x] Textract integrado para recuperar texto de páginas escaneadas.
- [x] El video explica el recorrido del PDF hasta la guía y reproduce un fragmento del audio real de Polly.
- [ ] Si se mostrará Textract, probar primero un PDF escaneado de punta a punta en la demo pública.

## Software funcional y entregables · 15 %

- [x] Título, descripción breve y Reto 3 definidos en el README.
- [x] README actualizado con enlaces, instalación, pruebas y arquitectura.
- [x] Demo web publicada y verificada por HTTPS. [Abrir PostulaSinBarreras](https://main.d1zxgkoobc3fyw.amplifyapp.com/)
- [x] Confirmar que el repositorio y su README se abren sin iniciar sesión. GitHub confirmó que el repositorio es público y devolvió el README con HTTP 200. [Repositorio](https://github.com/JorgeCY21/PostulaSinBarreras)
- [ ] Confirmar el CI de la revisión final en GitHub. La revisión publicada `168fb63` tiene el frontend en verde y el backend en rojo por Ruff. La corrección pasa localmente con Ruff 0.17.7 y queda por subir y verificar.
- [x] Preparar **un solo video de 4:40** con objetivos, componentes principales, demo funcional y uso de AWS. Se verificaron la duración y la decodificación de ambas pistas del MP4.
- [x] Abrir la demo y el README público con solicitudes sin autenticación.
- [ ] Publicar el enlace del video y comprobar desde una sesión externa que se reproduce sin pedir acceso.
- [ ] Registrar a quienes participaron activamente, enviar la entrega y guardar la confirmación.

## Texto para el formulario

| Campo | Contenido |
| --- | --- |
| Título | PostulaSinBarreras |
| Reto | Reto 3 · Impacto social |
| Descripción breve | PostulaSinBarreras convierte las bases de becas y convocatorias educativas en una ruta de preparación personalizada. A partir del PDF y del perfil del postulante, organiza los requisitos por etapa, muestra la cita y la página original cuando se pueden verificar y permite escuchar instrucciones y guardar el avance. El mismo análisis se reutiliza para generar rutas distintas mediante reglas. |
| Demo | [Abrir PostulaSinBarreras](https://main.d1zxgkoobc3fyw.amplifyapp.com/) |
| Código y README | [PostulaSinBarreras en GitHub](https://github.com/JorgeCY21/PostulaSinBarreras) |
| Integrantes | Jorge Condorios y Geraldine Umasi |
| Video | Añadir el enlace público o no listado del MP4 final de 4:40. |

## Orden de cierre

1. Subir el MP4 y comprobar en incógnito que el enlace reproduce el video completo.
2. Subir la corrección de CI y confirmar el resultado en GitHub Actions.
3. Enviar el formulario con los enlaces y los integrantes y guardar el comprobante.

El cronograma público indica entrega el **14 de diciembre**. El botón de registro del sitio corresponde a la inscripción al evento. Para la entrega del proyecto, usa el formulario que compartan los organizadores en el canal de participantes. [Cronograma oficial](https://codigofacilito.com/aws/hackathon)

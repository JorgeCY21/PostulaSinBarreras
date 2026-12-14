# Checklist de entrega de la hackathon

**PostulaSinBarreras · Reto 3 · Impacto social**

Fecha de revisión · 14 de diciembre de 2026

Lista basada en las páginas 8 y 9 de las bases oficiales. Una casilla vacía indica una tarea pendiente o una evidencia que todavía requiere confirmación. [Estado del proyecto](STATUS.md) · [Guion de 4:40](DEMO.md)

## Impacto tecnológico · 25 %

- [x] La solución aborda una barrera educativa concreta. Ayuda a estudiantes y egresados a entender qué les pide una convocatoria y cómo preparar sus requisitos.
- [x] El producto permite consultar la fuente, escuchar la instrucción, marcar un requisito y retomar el avance.
- [ ] En el video, mostrar un caso completo desde la apertura de la convocatoria hasta la preparación de un requisito con su fuente.
- [ ] Si hay tiempo, comparar cuánto tarda una persona en identificar el mismo requisito leyendo las bases y usando la guía. Indicar cómo se midió si se presenta la cifra.

## Innovación · 25 %

- [x] Un mismo PDF se transforma en un procedimiento estructurado y genera rutas distintas mediante un motor de reglas.
- [x] Beca Horizonte permite comparar los perfiles de estudiante matriculado y egresado. El motor recalcula la ruta sin volver a invocar Bedrock.
- [ ] Grabar la comparación con la misma convocatoria y mostrar cómo cambia la constancia pedida.
- [ ] Si se presenta la caché, mostrar la evidencia de la segunda ingesta por operador con `cache_hit=true`. Utilizar mediciones verificadas para cualquier cifra de latencia, ahorro o rendimiento.

## Uso de servicios AWS · 35 %

- [x] Demo en Amplify y backend desplegado con API Gateway, Lambda, S3, SQS, DynamoDB y Bedrock.
- [x] Audio de Polly verificado en la demo. El README documenta la función de cada servicio.
- [x] Textract integrado para recuperar texto de páginas escaneadas.
- [ ] En el video, explicar el recorrido del PDF desde la carga hasta la guía y reproducir parte de una instrucción en audio.
- [ ] Si se mostrará Textract, probar primero un PDF escaneado de punta a punta en la demo pública.

## Software funcional y entregables · 15 %

- [x] Título, descripción breve y Reto 3 definidos en el README.
- [x] README actualizado con enlaces, instalación, pruebas y arquitectura.
- [x] Demo web publicada y verificada por HTTPS. [Abrir PostulaSinBarreras](https://main.d1zxgkoobc3fyw.amplifyapp.com/)
- [ ] Confirmar que el repositorio público y su README se abren sin iniciar sesión. Revisar el CI de la revisión final. [Repositorio](https://github.com/JorgeCY21/PostulaSinBarreras)
- [ ] Grabar **un video final por equipo**, con objetivos, componentes principales, demo funcional y explicación del uso de AWS. Apuntar a **4:30–4:45**. El video es obligatorio y superar los **5 minutos** descalifica el proyecto.
- [ ] Probar los enlaces de la demo, el repositorio y el video desde incógnito. Comprobar que el video se reproduce sin solicitar acceso.
- [ ] Registrar a quienes participaron activamente, enviar la entrega y guardar la confirmación.

## Orden de cierre

1. Grabar y revisar el video con los cuatro criterios.
2. Probar los enlaces desde incógnito y comprobar la duración final.
3. Enviar el formulario con los enlaces y los integrantes, y guardar el comprobante.

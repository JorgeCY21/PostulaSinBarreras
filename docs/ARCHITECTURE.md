# Arquitectura

![Arquitectura de PostulaSinBarreras en AWS](architecture.svg)

[PNG para diapositivas](architecture.png) · [Fuente Mermaid](architecture.mmd) · [Evaluación final del despliegue](FINAL_EVALUATION.md)

El frontend React en Amplify consume la API HTTP de FastAPI. Las cargas públicas crean un trabajo privado protegido por token. La ingesta editorial usa una CLI con identidad AWS y conserva versiones de procedimientos publicados.

La API guarda las bases en S3 y envía el trabajo a SQS. Una Lambda extrae texto por página con pypdf, recurre a Textract cuando encuentra páginas sin texto y usa Bedrock para estructurar los requisitos. El compilador valida el esquema, el grafo de dependencias y la coincidencia literal de las citas con el texto extraído. La coincidencia literal permite rastrear el fragmento. La interpretación de una condición sigue sujeta al contenido y contexto de las bases.

DynamoDB separa catálogo, trabajos, caché y sesiones. El motor de reglas de la API aplica respuestas y recalcula la ruta. El navegador accede a sus trabajos y sesiones por token. Los archivos y audios se descargan de S3 mediante URLs temporales. Polly sintetiza audio de instrucciones y S3 guarda el audio por texto, motor y voz. CloudWatch conserva logs de ambas funciones según la configuración de la plantilla. IAM autoriza llamadas a servicios desde las funciones y la CLI.

En local se usa SQLite para sesiones y un PDF ficticio con JSON versionado como entrada al compilador. El modo local se anuncia en la interfaz y admite lectura del navegador cuando está disponible.

Iconografía oficial de AWS, tomada del paquete de julio de 2026. [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/)

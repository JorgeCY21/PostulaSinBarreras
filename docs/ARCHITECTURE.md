# Arquitectura

El frontend React consume la API REST de FastAPI. El dominio valida el esquema declarativo y ejecuta las reglas sin tener acceso al SDK de AWS. El compilador extrae texto por página con pypdf y contrasta citas literales normalizadas. Una cita coincidente respalda el fragmento textual y todavía requiere revisión semántica.

```mermaid
flowchart TD
  Operator["Operador IAM"] --> S3["S3 privado"]
  Operator --> SQS["SQS"]
  SQS --> Worker["Lambda de procesamiento"]
  Worker --> S3
  Worker --> Bedrock["Bedrock Converse"]
  Worker --> Data["DynamoDB"]
  Web["React en Amplify"] --> API["API Gateway y Lambda"]
  API --> Data
  API --> S3
  API --> Polly["Polly"]
```

DynamoDB separa procedimientos, trabajos, caché y sesiones. El operador revisa y publica por CLI. El navegador accede únicamente al catálogo publicado y a su propia sesión por token. Los documentos y audios viven en S3 privado y se abren mediante enlaces temporales.

En local se usa SQLite para sesiones, un PDF ficticio y un JSON versionado como entrada al mismo compilador. El modo local se anuncia en la interfaz. Utiliza lectura del navegador si está disponible.

## Decisiones iniciales

- Se eligió pypdf por su licencia BSD de tres cláusulas y su empaquetado sin extensiones nativas.
- La ingestión se mantiene bajo IAM. La CLI sustituye la carga y la consulta pública de trabajos durante esta etapa.
- El runtime objetivo de Lambda es Python 3.12. Las primeras pruebas locales se ejecutaron con Python 3.13.15.

# Despliegue AWS

Confirma con el equipo la cuenta, los créditos, el presupuesto, la región y el permiso para crear recursos. Configura un perfil individual con credenciales temporales. Verifica el acceso a un modelo Bedrock compatible con Converse y a una voz neural en español de Polly en la región escogida. Prepara el dominio HTTPS de Amplify que usará el frontend.

Desde la raíz del repositorio:

```powershell
aws sts get-caller-identity --profile postula
sam validate --lint --template-file infrastructure/template.yaml
sam build --use-container --template-file infrastructure/template.yaml
sam deploy --guided --profile postula
```

Indica la región verificada y los parámetros AllowedOrigin, BedrockModelId, BedrockModelArn y PollyVoiceId. Para un perfil de inferencia, incluye también los ARN exactos de los modelos en las regiones autorizadas. Revisa el cambio de IAM antes de desplegar. Configura el presupuesto y las alertas de CloudWatch para errores y mensajes en la DLQ.

Prueba el output ApiBase añadiendo /health. Conecta Amplify Hosting al repositorio autorizado, con frontend como raíz, fija Node 24 y configura VITE_API_BASE_URL con ApiBase. El build de Amplify requiere el lockfile generado y probado en un entorno con npm operativo. Configura una reescritura 200 de rutas SPA a /index.html que preserve los assets.

## Ingestión de bases

Ejecuta la CLI usando el Python con las dependencias del backend instaladas. Los ejemplos muestran el perfil postula. Sustituye REGIÓN y STACK por sus valores.

```powershell
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK submit contracts/fixtures/bases-horizonte.pdf
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK status JOB_ID
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK review JOB_ID
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK publish JOB_ID --review-complete
```

Contrasta título, institución, citas, condiciones y fechas con el PDF antes de publicar. Si detectas un error, deja el artefacto fuera del catálogo. Comprueba que el trabajo llega a READY y que la segunda carga idéntica indica cache_hit. Registra en CloudWatch las llamadas efectivas a Bedrock. Desde un navegador externo verifica el catálogo, los perfiles, la persistencia, el PDF y el MP3 real de Polly.

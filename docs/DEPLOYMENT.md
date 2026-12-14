# Despliegue AWS

Confirma con el equipo la cuenta, los créditos, el presupuesto, la región y el permiso para crear recursos. Configura un perfil individual con credenciales temporales. Verifica el acceso a un modelo Bedrock compatible con Converse y a una voz en español de Polly en la región escogida. Prepara el dominio HTTPS de Amplify que usará el frontend.

Desde la raíz del repositorio:

```powershell
aws sts get-caller-identity --profile postula
sam validate --lint --template-file infrastructure/template.yaml
sam build --use-container --template-file infrastructure/template.yaml
foreach ($function in @('Api', 'Worker')) {
    $localDatabaseCopy = Join-Path ".aws-sam/build/$function" 'postula.sqlite3'
    if (Test-Path -LiteralPath $localDatabaseCopy) {
        Remove-Item -LiteralPath $localDatabaseCopy -ErrorAction Stop
    }
}
sam deploy --guided --profile postula
```

Antes de publicar los artefactos generados, comprueba que no incluyan archivos de entorno, bases locales ni credenciales. El paso anterior retira del paquete la copia de la base SQLite por defecto y conserva la base del entorno local.

Indica la región verificada y los parámetros AllowedOrigin, BedrockModelId, BedrockModelArn, PollyVoiceId y PollyEngine. Para Ohio (us-east-2), usa `PollyEngine=standard` con una voz en español confirmada mediante `aws polly describe-voices`. Para un perfil de inferencia, incluye también los ARN exactos de los modelos en las regiones autorizadas. Revisa el cambio de IAM antes de desplegar. Configura el presupuesto y las alertas de CloudWatch para errores y mensajes en la DLQ.

Prueba el output ApiBase añadiendo /health. La demo usa una publicación manual de Amplify Hosting. Compila frontend con `VITE_API_BASE_URL` configurada al valor de ApiBase y sube un ZIP con el contenido de `dist` en la raíz del archivo. Amplify tiene una reescritura 200 de rutas SPA a /index.html que preserva los archivos estáticos. Para automatizar publicaciones futuras, conecta Amplify al repositorio autorizado, con frontend como raíz y Node 24.

## Ingestión de bases

El worker usa Amazon Textract cuando encuentra páginas sin texto seleccionable. Se ejecuta en la misma región del bucket y completa el texto por página antes de enviar las bases a Bedrock. Después de desplegar, prueba también con un PDF escaneado y compara las citas de la guía con sus páginas originales.

Ejecuta la CLI usando el Python con las dependencias del backend instaladas. Si el perfil se creó mediante `aws login`, el Python desde el que se ejecuta la CLI necesita también `botocore[crt]`. Los ejemplos muestran el perfil postula. Para la demo usa `us-east-2` y `postulasinbarreras-demo` como región y stack.

```powershell
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK submit contracts/fixtures/bases-horizonte.pdf
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK status JOB_ID
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK review JOB_ID
python scripts/ingest_operator.py --profile postula --region REGIÓN --stack STACK publish JOB_ID --review-complete
```

Contrasta título, institución, citas, condiciones y fechas con el PDF antes de publicar. Si detectas un error, deja el artefacto fuera del catálogo. Comprueba que el trabajo llega a READY y que la segunda carga idéntica indica cache_hit. Registra en CloudWatch las llamadas efectivas a Bedrock. Desde un navegador externo verifica el catálogo, los perfiles, la persistencia, el PDF y el MP3 real de Polly.

### Publicar correcciones en una versión nueva

Guarda el JSON del comando `review`, corrige la extracción y contrástala con las bases. Desde la raíz del repositorio, publica una versión numérica nueva con la CLI del operador:

```powershell
python scripts/ingest_operator.py --profile postula --region us-east-2 --stack postulasinbarreras-demo revise JOB_ID v2 procedimiento-corregido.json --review-complete
```

La CLI valida el esquema y vuelve a contrastar las citas con el PDF de origen. Usa `--pdf bases-actualizadas.pdf` si corresponde una edición digital nueva de las bases. El procedimiento original y sus sesiones conservan su versión. La nueva versión aparece en el catálogo una vez publicada. El rol de IAM del operador necesita lectura y escritura de los objetos del procedimiento, lectura de los trabajos y escritura en la tabla de procedimientos. Para revisar las bases escaneadas de origen, también necesita acceso a Textract.

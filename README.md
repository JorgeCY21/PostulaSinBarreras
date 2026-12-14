<p align="center">
  <img src="frontend/public/brand-mark.png" width="72" height="72" alt="">
</p>

<h1 align="center">PostulaSinBarreras</h1>

<p align="center"><strong>Convierte las bases de una convocatoria en una ruta de postulación que puedes seguir paso a paso.</strong></p>

<p align="center">Hackathon AWS desde Cero 2026 · Reto 3 · Impacto social</p>

<p align="center">
  <a href="https://main.d1zxgkoobc3fyw.amplifyapp.com/"><strong>Abrir la demo</strong></a> ·
  <a href="https://main.d1zxgkoobc3fyw.amplifyapp.com/convocatorias">Explorar convocatorias</a> ·
  <a href="#ejecutar-en-local">Ejecutar en local</a>
</p>

## El problema

Las bases de una beca o programa educativo suelen repartir entre varias páginas los requisitos, las excepciones y los plazos. Para alguien que postula por primera vez, descubrir qué documentos debe preparar puede exigir varias lecturas del mismo PDF.

PostulaSinBarreras ayuda a estudiantes y egresados a identificar lo que les corresponde, entender cómo prepararlo y retomar su avance. Cada requisito muestra su fuente cuando se puede contrastar con las bases o indica que necesita revisión.

## Pruébalo en la demo

1. Abre **Convocatorias**, elige **Beca Horizonte** e inicia una postulación. Es una convocatoria ficticia que puedes probar sin usar datos personales.
2. Elige **Estoy estudiando** para ver la constancia de matrícula. Cambia el perfil a **Ya egresé** para ver cómo la ruta pasa a pedir la constancia de egreso.
3. Abre **Ver guía** para leer los pasos, escuchar la instrucción y consultar la página original. Marca un requisito como preparado y retómalo desde **Mis postulaciones**.

También puedes [subir las bases públicas de otra convocatoria](https://main.d1zxgkoobc3fyw.amplifyapp.com/subir-pdf). Cuando termine el análisis, la orientación queda disponible en el historial de ese navegador. La interfaz incluye navegación por teclado, texto grande, alto contraste y control de velocidad de audio.

## Qué distingue a PostulaSinBarreras

**Un PDF, distintas rutas.** Amazon Bedrock extrae requisitos, condiciones y citas en un formato estructurado. El backend valida la estructura y contrasta las citas con el texto de la página indicada. A partir de ese procedimiento, un motor de reglas recalcula la ruta cuando el usuario cambia su perfil, sin volver a invocar el modelo.

El sistema guarda el avance por convocatoria y permite marcar un requisito preparado mientras conserva cualquier aviso de revisión de las bases. Así el usuario puede avanzar y saber qué información necesita contrastar.

La ruta muestra el avance de cada etapa por separado. Si las bases exigen un pase oficial, la etapa correspondiente queda en espera hasta que lo confirmes. La guía también comprueba las restricciones documentadas sobre institución educativa pública o privada y destaca las indicaciones citadas para exámenes y entrevistas, como la sede, la puerta de ingreso o los criterios de evaluación.

## Arquitectura en AWS

```mermaid
flowchart TD
    Web["React en Amplify Hosting"] --> API["API Gateway y Lambda"]
    API --> S3["S3 privado"]
    API --> Queue["SQS"]
    Queue --> Worker["Lambda de procesamiento"]
    Worker --> S3
    Worker --> OCR["Textract"]
    Worker --> Model["Bedrock"]
    Worker --> Data["DynamoDB"]
    API --> Data
    API --> Voice["Polly"]
```

| Servicio | Función en el producto |
| --- | --- |
| **AWS Amplify Hosting** | Publica el frontend de React y TypeScript. |
| **Amazon API Gateway y AWS Lambda** | Exponen la API FastAPI y ejecutan el procesamiento de PDF. |
| **Amazon S3 y Amazon SQS** | Guardan las bases, los procedimientos y el audio en almacenamiento privado, y ponen los análisis en cola. |
| **Amazon Textract y Amazon Bedrock** | Textract recupera texto de páginas sin texto seleccionable. Bedrock, con Amazon Nova Lite, estructura los requisitos y genera la guía. |
| **Amazon DynamoDB** | Persiste los trabajos, procedimientos, sesiones y entradas de caché. |
| **Amazon Polly** | Genera en español el audio de las instrucciones. |

La demo está desplegada en **Ohio (`us-east-2`)**. La infraestructura se define con AWS SAM. [Instrucciones de despliegue](docs/DEPLOYMENT.md)

## Ejecutar en local

Requisitos **Python 3.12** y **Node.js 24**. Desde la raíz del repositorio, abre dos terminales de PowerShell.

**Terminal 1 · API**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

**Terminal 2 · Frontend**

```powershell
cd frontend
npm ci
npm run dev
```

Abre [la app local](http://localhost:5173) o [la documentación de la API](http://localhost:8000/docs). El entorno local usa Beca Horizonte y SQLite. La carga y el análisis de PDF están disponibles en la demo AWS. Para apuntar el frontend a otra API, configura `VITE_API_BASE_URL` con su URL base, incluido `/api/v1`. [Variables de entorno](.env.example)

### Pruebas

| Carpeta | Comandos |
| --- | --- |
| `backend/` | `.\.venv\Scripts\python.exe -m pytest -q` |
| `frontend/` | `npm run typecheck`, `npm test`, `npm run build` |

Las pruebas cubren, entre otros casos, las rutas por perfil, la verificación de citas, el progreso, la recuperación de sesiones y la conservación de varios PDF analizados. [Evidencias y alcance de las pruebas](docs/TESTING.md)

## Alcance de la demo

- Para analizar bases, sube documentos públicos en PDF de hasta **2 MB** y **30 páginas**. Los PDF escaneados deben ser legibles.
- El acceso a un PDF subido vence a los **7 días**. **Mis postulaciones** se conserva en el navegador donde la usaste.
- La guía sirve para preparar una postulación. La institución convocante revisa los documentos y toma la decisión oficial.

## Equipo y documentación

**Jorge Condorios** y **Geraldine Umasi** · PostulaSinBarreras

[Especificación maestra](docs/SPECIFICATION.md) · [Contrato de API](docs/API.md) · [OpenAPI](docs/openapi.json) · [Guion de la demo](docs/DEMO.md)

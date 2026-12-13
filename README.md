# PostulaSinBarreras

Reto 3 · Impacto social · Hackathon AWS desde Cero

PostulaSinBarreras ayuda a estudiantes a interpretar las bases de convocatorias educativas y preparar una ruta de postulación. Su núcleo transforma las bases en un procedimiento declarativo, contrasta citas del PDF y aplica reglas deterministas para personalizar las tareas. Los avances pertenecen a la sesión del estudiante.

## Ejecutar en local

Requiere Python 3.12 y Node 24. Para las pruebas locales iniciales se usó Python 3.13.15.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

En otra terminal desde la raíz:

```powershell
cd frontend
npm install
npm run dev
```

Abre http://localhost:5173. La API local documenta sus rutas en http://localhost:8000/docs. La convocatoria ficticia Beca Horizonte permite comparar las rutas de una persona matriculada y una egresada. El servidor local usa SQLite y la voz disponible en el navegador.

## Pruebas

Desde backend ejecuta `python -m pytest -q`. Desde frontend ejecuta `npm run typecheck`, `npm test` y `npm run build` después de instalar dependencias.

- [Especificación maestra](docs/SPECIFICATION.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Estado](docs/STATUS.md)
- [Pruebas](docs/TESTING.md)
- [Despliegue](docs/DEPLOYMENT.md)
- [Guion](docs/DEMO.md)

El estado comprobado de AWS y los bloqueos de entorno se registran en el documento de estado.

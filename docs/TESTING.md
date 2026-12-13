# Evidencia local

| Criterio | Resultado local |
|---|---|
| CA-003 | Firma inválida y PDF corrupto rechazados |
| CA-004 y CA-005 | Matriculado y egresado reciben rutas distintas. Sin respuesta, el requisito queda por determinar |
| CA-006 y CA-018 | Progreso sobre obligatorios aplicables. Las dudas permanecen separadas |
| CA-007 | Se sirve el PDF de la convocatoria ficticia y se contrastan sus citas |
| CA-009 | Otro cliente HTTP recupera posición y progreso |
| CA-010 y CA-011 | JSON inválido se rechaza y cita inventada requiere revisión |
| CA-013 y CA-014 | Token incorrecto denegado. Una mutación con revisión anterior recibe 409 |
| CA-021 | La sesión eliminada deja de estar disponible |

Pytest verifica también condiciones compuestas, tipos estrictos, dependencias cíclicas y claves de caché. La prueba de clave de caché no mide la deduplicación real en AWS. Los flujos de navegador, AWS, accesibilidad, prompt injection en Bedrock y latencia todavía requieren ejecución.

Para medir innovación, usa el PDF sintético, revisa los tres requisitos contra el documento y compara un mismo conjunto de tareas con el enfoque de consultas por paso. Registra resultado por tarea, invocaciones, tokens y latencias. Conserva los logs de la segunda ingestión y confirma la ausencia de invocaciones nuevas durante la personalización. Separa resultados técnicos de cualquier evaluación con personas.

Desde la raíz, `python scripts/smoke_local.py` levanta Uvicorn en un puerto temporal con SQLite aislado. Verifica por HTTP salud, catálogo, creación, perfil y borrado. Pasó en esta sesión.

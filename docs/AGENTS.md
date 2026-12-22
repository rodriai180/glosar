# docs/

Documentación del producto y del plan. Qué define cada archivo: tabla "Dónde está cada cosa" del AGENTS.md de la raíz.

## Reglas

- Marcar `[x]` en el plan de la fase activa al terminar cada casilla, en el mismo commit que la implementa. Las `(humano)` las marca una persona.
- No cambiar el alcance de una parte sin aprobación del usuario; si aparece algo nuevo, proponerlo o anotarlo en ESTADO.md, "Ideas sin ubicar".
- Los planes cerrados (docs/plan/cerrados/) son históricos: no se leen para trabajar ni se actualizan.
- Mantener MODELO_DATOS.md sincronizado con firestore.rules y con src/app/shared/modelo.ts.
- Cualquier atajo de seguridad o privacidad va a DEUDA_TECNICA.md.
- Lo que no se sabe queda como "Por definir", nunca inventado.
- docs/ejemplos/: material de la médica (plantilla VGI), sin datos reales de pacientes.

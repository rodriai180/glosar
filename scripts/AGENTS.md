# scripts/

Scripts de desarrollo: iniciar los emuladores, cargar datos de prueba y correr los tests contra los emuladores.

## Reglas

- Scripts Node (`.mjs`), sin bash ni PowerShell, para que funcionen en Windows, macOS y Linux.
- Exponerlos como scripts npm en package.json (`emulators`, `seed`, `test:emu`, `ux`, `verificar`, `fase`, `examen`).
- Del Método RodriAI: verificar.mjs corre los controles de "Terminado" (pasos ajustados a los comandos reales; detalle en .verificar/), fase.mjs es el loop de una fase (una sesión de Claude Code por parte, métricas en docs/plan/metricas.csv) y examen.mjs mide al revisor con los casos de examen/.
- Nunca tocar el proyecto de producción. Los scripts que escriben datos fijan ellos mismos `FIRESTORE_EMULATOR_HOST` y `FIREBASE_AUTH_EMULATOR_HOST` antes de inicializar el Admin SDK.
- Los tests usan el projectId `demo-glosar`, que no puede llegar a producción.
- Los datos de prueba son inventados: nunca datos reales de pacientes.
- El seed es idempotente: correrlo dos veces deja el mismo estado.
- Los datos exportados del emulador no se suben a git.
- Para habilitar cuentas reales en los emuladores, listarlas en `scripts/medicos.local.json` (`[{ "email", "nombre" }]`, ignorado por git); el seed las carga.
- Clave de datos de prueba (parte 21): el seed crea `claves/{uid}` para cada médica de los emuladores con la frase provisoria de la app, así se entra sin que pida nada. Con `npm run seed -- --con-frase` (lo usa `npm run ux`) quedan con la frase `frase de prueba de glosar` y el código de recuperación `PRUEBA-GLOSAR-2026`. Los pacientes (nombre, documento y contacto) y los adjuntos del seed van cifrados con esa clave.

# Glosar

App mobile first para que una médica documente sus consultas hablando y la IA ordene la historia y genere los informes.

## Dónde está cada cosa

| Archivo | Qué define |
|---|---|
| docs/PRODUCTO.md | Problema, usuario, tareas clave, alcance |
| docs/DOMINIO.md | Glosario, conceptos, estados y reglas de negocio (R1, R2...) |
| docs/UX.md | Contrato de usabilidad: pantallas, toques, estados, diseño |
| docs/plan/ESTADO.md | Fase activa, decisiones a confirmar, pruebas humanas pendientes |
| docs/plan/PLAN_*.md | Un plan por fase; los cerrados, en docs/plan/cerrados/ |
| docs/MODELO_DATOS.md | Esquema de Firestore; en sincronía con firestore.rules y src/app/shared/modelo.ts |
| docs/DEUDA_TECNICA.md | Atajos aceptados y cómo resolverlos |

Cada dato vive en un solo archivo. Si algo cambia, se cambia ahí y en ningún otro lado.

## Decisiones técnicas

- Angular (última estable): standalone, signals, control flow, rutas con carga diferida. npm
- Firebase plan Spark: Auth, Firestore y Hosting. Sin Storage (exige Blaze): los archivos van cifrados a Firestore
- PWA con @angular/pwa (iOS como PWA desde Safari). Capacitor recién en la fase nativa (webDir dist/glosar/browser)
- Tests: Vitest (unidad), Emulator Suite (integración), Playwright (usabilidad)
- IA: Firebase AI Logic con la Gemini Developer API, Gemini Flash-Lite estable, protegida con App Check
- Google Calendar API, solo de la app hacia Google. OAuth en el cliente; el permiso vive solo en la pestaña

## Estándares de código

1. Lo más simple que cumpla el criterio de éxito. Sin funciones extra ni programación defensiva innecesaria.
2. SOLID con criterio: una responsabilidad por servicio o componente. No crear interfaces ni capas sin un segundo uso real.
3. Una carpeta por funcionalidad en src/app/. A `shared/` va solo lo que usan dos o más.
4. Repetido tres veces, se extrae. Dos veces, se tolera.
5. Ante un error, causa raíz con evidencia antes de arreglar. No adivinar.
6. Los nombres salen del glosario de DOMINIO.md. Cada regla de negocio tiene un test que la nombra (R1, R2...).
7. Últimas versiones de las librerías y enfoques idiomáticos vigentes. README mínimo.
8. Sin emojis. Interfaz y documentos en español.

## Seguridad y privacidad (bloqueante)

- Solo usan la app las cuentas de Google con email verificado listadas en `medicos/{email}`; las reglas lo comprueban en cada lectura y escritura
- Reglas de Firestore cerradas por defecto; cada colección tiene tests de acceso permitido y denegado
- Ninguna clave secreta en el cliente ni en git (nunca API keys de Gemini; la configuración web de Firebase es pública). Ninguna frase ni código real en el código: los de prueba solo existen en los emuladores
- Los tests y scripts usan emuladores (projectId `demo-glosar` en los tests), nunca producción. La IA y Google Calendar siempre simulados
- Datos de prueba siempre inventados. Solo pacientes inventados mientras se use la cuota gratuita de Gemini
- Nombre, documento, nacimiento y contacto del paciente, y los adjuntos, se guardan solo cifrados en el celular (AES-GCM) con la clave de la médica, que vive solo en memoria
- Nada identificable llega a Gemini: todo pasa por el servicio único de IA y su seudonimización. Los audios van en la llamada y se descartan: se guarda solo el texto
- A Google Calendar solo van las iniciales y la hora ("Consulta M. L."), nunca datos clínicos
- Las fotos se tapan antes de guardarse o mandarse a la IA
- Todo cambio se guarda junto con su entrada del registro de accesos (`RegistroService.guardar`)

## IA

- Todas las llamadas pasan por `IaService`, con límite diario
- Transcribe, ordena, resume y extrae. Nunca diagnostica ni interpreta imágenes: la médica interpreta y firma
- Lo que genera o extrae la IA (informe, medicación, paraclínica) se muestra como borrador hasta que la médica confirma
- Los puntajes de las escalas los calcula el código. Las sugerencias clínicas solo salen de las guías cargadas, citando guía y año
- `evals/`: casos de ejemplo con el resultado esperado. Se corren al cambiar un prompt o un modelo. Los tests con la IA simulada no miden si la IA responde bien.

## Terminado significa

1. `npm run verificar` pasa (tests, build, integración y usabilidad)
2. `revisor` devuelve APROBADO
3. `revisor-ux` devuelve APROBADO, si la parte toca pantallas
4. Casillas marcadas y commit en la rama de trabajo, con qué se hizo, qué quedó pendiente y por qué

## Autonomía

**Decidir solo:** implementación, nombres, estructura de archivos, tests, textos y ajustes de UX que no cambian el alcance, y la opción más simple entre equivalentes. Lo provisorio se anota en ESTADO.md, "Decisiones a confirmar". Lo que necesita el celular o datos de la médica queda como `(humano)` y se sigue.

**Frenar y consultar:** cualquier escritura, borrado o publicación en producción (Firestore, reglas, índices, Hosting); cambios al modelo de datos aprobado (MODELO_DATOS.md); dependencias nuevas, Cloud Functions, plan Blaze o servicios pagos; cambios de alcance; algo que contradiga PRODUCTO.md, DOMINIO.md, UX.md, lo que pidió la médica o las reglas de privacidad; borrar datos del usuario o hacer push forzado.

**Cómo frenar:** hacer commit de lo que haya, escribir `docs/plan/FRENO.md` con la decisión, las opciones, la recomendación y una última línea `RESPUESTA:` vacía, y terminar. El usuario completa esa línea.

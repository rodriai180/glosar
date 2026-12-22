# Diagnóstico de usabilidad

`npm run ux` del 22/12/2026, al adoptar el Método RodriAI, sin cambiar código de la app. Es la entrada de la fase 3. Detalle completo: .verificar/ux.log; capturas: e2e/capturas/.

## Resumen

- 23 pantallas en 3 tamaños: 27 pasan y 42 fallan. Todas las fallas son de celular (movil-chico 360 px y movil 390 px); escritorio pasa entero.
- Fallan solo dos medidas: zonas táctiles menores a 44 px (21 pantallas) y campos con letra menor a 16 px (7 pantallas).
- Pasan en todas: nada se sale de ancho, sin problemas graves ni críticos de accesibilidad (axe) y sin errores de consola de la app.
- Pasan enteras: Ingresar y Sin acceso (no tienen el encabezado).

## Común a todas las pantallas con sesión (21)

El encabezado: el link "Glosar" mide 54x27 y el botón "Cerrar sesión" 106x39. Arreglarlo una vez (app.html) resuelve la única falla de 7 pantallas: inicio, paciente (Consultas, Chat y Ficha), asistente, importar y prueba de IA.

## Por pantalla (además del encabezado)

| Pantalla | Zonas táctiles menores a 44 px | Campos con letra menor a 16 px |
|---|---|---|
| Desbloquear | | el campo de la frase |
| Nuevo paciente | | los 6 campos |
| Paciente, Evolución | 5 links "Consulta" de 62x21 | |
| Nueva consulta | | fecha, plantilla (select) y motivo (textarea) |
| Consulta abierta | "Volver al paciente" 125x21 | |
| Consulta cerrada | "Volver al paciente" 125x21 | |
| Cerrar consulta | "Volver a la consulta" 136x21 | |
| Agenda | botones "‹" y "›" de 39x50 | 1 campo |
| Plantillas | "Volver a pacientes" 127x21 | |
| Plantilla nueva | "Volver a plantillas" 123x21 | 7 campos y 6 textareas |
| Plantilla VGI | "Volver a plantillas" 123x21 | 8 campos y 7 textareas |
| Guías clínicas | "Volver a pacientes" 127x21 | 5 campos y 1 textarea |
| Registro de accesos | 41 links "María López" de 86x21 (uno por entrada) | |
| Configuración | "Volver a pacientes" 127x21 | |

## Lo que la medida no ve

- El inicio pasa la medida de zonas táctiles porque su fila de siete links (Asistente, Agenda, Plantillas, Guías, Importar, Registro, Configuración) está dentro de un párrafo, y la medida no controla links dentro de párrafos. Es el "menú de links como inicio" que UX.md y `revisor-ux` piden evitar, y no hay barra inferior.
- Toques por tarea, estados (cargando, vacío, error, sin conexión) y si cada pantalla se entiende en 5 segundos: los mira `revisor-ux` en las capturas. No se corrió en esta adopción.

## Condiciones de la medición

- Emuladores con los datos de scripts/seed.mjs y sesión de medica@glosar.test, creada una vez por e2e/sesion.setup.ts.
- Bloqueados en los tests: la IA (Gemini) y el App Check de producción. En desarrollo la app pide un token de App Check de depuración que no está registrado y Google responde 403 o 429; esos errores no se cuentan porque no son de la app ni aparecen en producción.

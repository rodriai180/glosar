<!-- docs/code_review.md -->

# Revisión de código

Revisión de `src/app` (todas las features) hecha el 2026-12-21. No se tocó ningún archivo: este documento solo registra hallazgos y las acciones propuestas para resolverlos. `npm test` y `npm run test:emu` pasan completos (119 y 49 tests) antes de esta revisión, así que ninguno de estos problemas está cubierto hoy por los tests existentes.

Orden: de mayor a menor impacto.

## 1. La cuota diaria de IA se puede exceder por una carrera entre leer y contar el uso

**Dónde:** `src/app/ia/ia.service.ts:79` (método `llamar`)

**Problema:** `llamar()` primero lee el contador del día con `firstValueFrom(this.uso.llamadasHoy())` y recién después, en un paso separado, llama a `this.uso.registrar()`. Entre esos dos pasos no hay ninguna transacción.

**Escenario de falla:** con el contador en 499 de 500, dos llamadas a la IA que se disparan casi al mismo tiempo (por ejemplo una transcripción de voz y un turno del asistente, o dos pestañas abiertas) leen "499 < 500" antes de que cualquiera de las dos incremente el contador, y las dos terminan llamando a Gemini. El límite diario documentado en la Parte 9 del plan deja de cumplirse justo en el caso que importa: cerca del límite.

**Acción:** mover el chequeo y el incremento a una única transacción de Firestore (`runTransaction`), leyendo y escribiendo el documento `usoIa/{uid}_{fecha}` de forma atómica, o aceptar explícitamente el margen de error como deuda técnica documentada en `docs/DEUDA_TECNICA.md` si el volumen de uso real (una sola médica, cuota de 500) hace improbable la carrera.

## 2. Un evento de Google Calendar puede quedar huérfano si falla la escritura en Firestore

**Dónde:** `src/app/calendario/citas.service.ts:54-67` (métodos `crear` y `mover`)

**Problema:** `crear()` y `mover()` llaman primero a Google Calendar y recién después escriben o actualizan Firestore. Si la llamada a Google tiene éxito pero el `registro.guardar()` posterior falla (sin conexión, regla denegada, error transitorio), no hay compensación: el evento queda creado/movido en Google sin que exista (o sin que se actualice) la cita en Firestore.

**Escenario de falla:** la médica agenda una cita con Google Calendar conectado; el evento se crea en Google pero la escritura en Firestore falla. La pantalla muestra "No se pudo agendar la cita. Probá de nuevo." y la médica reintenta: esto crea una segunda cita con un segundo evento en Google, mientras el primer evento queda en el calendario real sin ninguna cita asociada y sin que nada lo limpie.

**Acción:** si Firestore falla después de crear el evento en Google, intentar borrar el evento recién creado antes de propagar el error (compensación), o registrar el `googleEventId` ya creado en un lugar que permita reconciliarlo manualmente. Como mínimo, documentar el caso en `docs/DEUDA_TECNICA.md` si no se resuelve ahora.

## 3. Reintentar una importación fallida duplica el paciente

**Dónde:** `src/app/importar-exportar/importar.service.ts:14-20`

**Problema:** `importar()` crea el paciente y después recorre secuencialmente sus consultas con `consultas.importar()`. Si una escritura falla a mitad del `for`, el paciente queda creado con solo algunas consultas, y no hay ninguna marca de "importación a medio terminar".

**Escenario de falla:** se importa un markdown con varias consultas fechadas; el paciente y algunas consultas se crean, y luego una escritura falla (red, cuota). La pantalla de importación muestra un mensaje genérico y deja el formulario listo para reintentar; la médica vuelve a tocar "Importar paciente" y se crea un segundo paciente con el mismo nombre, con el resto del historial repartido entre los dos.

**Acción:** antes de reintentar, chequear si ya existe un paciente con el mismo nombre y documento creado por una importación incompleta (o usar un id determinístico/idempotente para el alta), o deshacer el paciente ya creado si alguna consulta falla. Alternativa más simple dado el alcance del MVP: deshabilitar el botón de reintento tras un fallo y pedir que la médica avise, dejando el caso documentado como deuda técnica.

## 4. Reintentar "Nueva consulta" desde una cita puede duplicar la consulta

**Dónde:** `src/app/consultas/nueva-consulta.ts:61-75`

**Problema:** `guardar()` crea la consulta y recién después llama a `citas.vincularConsulta()`. Si la consulta se crea pero el paso de vincular con la cita falla, el `catch` muestra el mismo mensaje genérico de fallo total, aunque la consulta ya exista en Firestore.

**Escenario de falla:** se abre "Nueva consulta" desde una cita de la agenda; `consultas.crear()` tiene éxito pero `vincularConsulta()` falla porque la cita fue borrada o movida justo en ese momento. La médica ve "No se pudo abrir la consulta. Probá de nuevo." y reintenta, creando una segunda consulta duplicada para el mismo paciente y fecha, mientras la primera queda huérfana (creada pero sin vincular a ninguna cita).

**Acción:** si `consultas.crear()` ya tuvo éxito, navegar igual a la consulta creada y mostrar el error de vinculación aparte (o reintentar solo el paso de vincular), en lugar de tratar todo el flujo como una unidad que falla entera.

## 5. El asistente oculta el motivo real cuando falla Google Calendar

**Dónde:** `src/app/asistente/asistente.ts:33-36`

**Problema:** el `catch` de `enviar()` distingue `ErrorIa` (muestra su mensaje) de cualquier otro error (mensaje genérico "No se pudo completar el pedido"). Un `ErrorGoogle` lanzado por `GoogleCalendarService` al ejecutar `crear_cita` cae en la rama genérica.

**Escenario de falla:** la médica pide "agendame a Juan el martes a las 10" con la sesión de Google Calendar vencida; `GoogleCalendarService` lanza `ErrorGoogle('Google Calendar no está conectado.')`, pero el asistente le muestra el mensaje genérico en vez de decirle que tiene que reconectar Google Calendar, que es la acción que realmente necesita tomar.

**Acción:** agregar el mismo tratamiento que tiene `ErrorIa` para `ErrorGoogle` (o unificar ambos bajo una interfaz común de "error con mensaje para la médica") en el `catch` de `Asistente.enviar()`.

## 6. `IaService.conversar()` puede lanzar un error sin el mensaje pensado para la médica

**Dónde:** `src/app/ia/ia.service.ts:68-72`

**Problema:** `conversar()` llama a `llamar()` (que sí mapea errores a `ErrorIa` con `mensajeDeError()`) pero después accede a `respuesta.candidates![0].content` fuera de ese `try/catch`, con una aserción de no-nulo.

**Escenario de falla:** Gemini devuelve una respuesta sin candidatos (por ejemplo, filtrada por seguridad) durante un turno de function calling del asistente o al generar un informe; `candidates![0]` lanza un `TypeError` crudo que no pasa por `mensajeDeError()`, y el error que llega a la pantalla no es ninguno de los mensajes pensados (`MENSAJE_AGOTADO`, `MENSAJE_POR_MINUTO`, `MENSAJE_ERROR`).

**Acción:** mover la validación de `candidates` dentro de `llamar()`, o chequear explícitamente `respuesta.candidates?.length` en `conversar()` y lanzar `ErrorIa(MENSAJE_ERROR)` si falta, antes de acceder al contenido.

## 7. El PDF puede imprimir caracteres acentuados corruptos cuando el texto llega en forma NFD

**Dónde:** `src/app/importar-exportar/pdf.ts:31-34` (función `codigo`) vs. `src/app/importar-exportar/pdf.ts:36-43` (función `anchoDe`)

**Problema:** `anchoDe()` normaliza el texto a NFD antes de medir el ancho de cada carácter, pero `codigo()` (la función que decide qué byte se escribe realmente en el stream del PDF) usa `charCodeAt(0)` sobre el carácter tal cual llega, sin normalizar. Si el texto de origen ya viene en NFD (una letra acentuada representada como letra base + marca diacrítica en un code point aparte, algo que pueden producir ciertos orígenes de importación o pipelines de texto del sistema operativo), la marca diacrítica queda fuera del rango ASCII/Latin-1 de `codigo()` y se reemplaza por "?".

**Escenario de falla:** el nombre de un paciente o un texto importado/dictado contiene una "ñ" u otra letra acentuada almacenada en forma NFD. En pantalla se ve bien (el navegador la compone visualmente), pero el PDF exportado muestra "n?" en el nombre del paciente o en el texto clínico.

**Acción:** normalizar el texto a NFC (`texto.normalize('NFC')`) una sola vez, al entrar a `generarPdf()` (o al principio de `lineas()`), antes de que `codigo()` y `anchoDe()` lo procesen, en lugar de normalizar a NFD solo para medir el ancho.

## 8. `compartir()` no deja rastro en consola cuando falla por un motivo real

**Dónde:** `src/app/importar-exportar/exportar-pdf.ts:76-83`

**Problema:** el `catch` de `compartir()` no llama a `console.error`, a diferencia del `catch` de `generar()` unas líneas arriba (línea 69) y de los demás catches genéricos del proyecto, que sí lo hacen desde el commit "Registrar en consola los errores que la pantalla muestra con un mensaje genérico".

**Acción:** agregar `console.error(e)` en el `catch` de `compartir()`, igual que en `generar()`, salvo para el caso ya excluido de `AbortError` (cancelar el menú de compartir no es un error real).

## 9. `login.ts` tampoco registra en consola los errores con mensaje genérico

**Dónde:** `src/app/auth/login.ts:20-24`

**Problema:** mismo patrón que el punto 8: el `catch` de `ingresar()` muestra un mensaje genérico para cualquier error de login que no sea "popup cerrado por el usuario", pero nunca llama a `console.error`, quedando fuera del alcance del commit que agregó esos logs en el resto de la app.

**Escenario de falla:** un login de Google real falla por un motivo distinto a cerrar la ventana (red, proyecto de Firebase mal configurado, popup bloqueado por el navegador) y la médica solo ve "No se pudo iniciar sesión. Probá de nuevo.", sin que quede ningún rastro en la consola del navegador para diagnosticarlo.

**Acción:** agregar `console.error(e)` en el `catch`, antes o después de la condición que filtra `auth/popup-closed-by-user`.

## 10. La conversión de fecha de nacimiento está duplicada en cuatro archivos (resuelto)

**Dónde:** `src/app/pacientes/ficha.ts:94`, `src/app/pacientes/paciente.ts:42`, `src/app/pacientes/historia.ts:20`, `src/app/importar-exportar/exportar.ts:17`

**Problema:** la misma línea (`fechaNacimiento?.split('-').reverse().join('/')`, de `AAAA-MM-DD` a `DD/MM/AAAA`) está copiada en cuatro lugares distintos, ninguno usando `src/app/shared/fechas.ts`, que ya es el lugar documentado para los demás helpers de fecha.

**Acción:** mover la conversión a una función en `src/app/shared/fechas.ts` (por ejemplo `fechaNacimientoLegible`) y usarla desde los cuatro sitios. Así, cualquier ajuste futuro (por ejemplo, qué hacer con una cadena vacía) se hace en un solo lugar.

**Hecho:** se agregó `fechaNacimientoLegible` en `shared/fechas.ts` y los cuatro archivos (`pacientes/ficha.ts`, `pacientes/paciente.ts`, `pacientes/historia.ts`, `importar-exportar/exportar.ts`) ahora la usan en vez de repetir la conversión. `npm test` sigue en 119/119.

## Resumen de acciones

| # | Archivo | Prioridad | Acción |
| --- | --- | --- | --- |
| 1 | ia/ia.service.ts | Alta | Hacer atómica la lectura + incremento del contador de uso de IA |
| 2 | calendario/citas.service.ts | Alta | Compensar o documentar el evento de Google huérfano si falla Firestore |
| 3 | importar-exportar/importar.service.ts | Media | Evitar duplicar el paciente al reintentar una importación fallida |
| 4 | consultas/nueva-consulta.ts | Media | No tratar como fallo total un error de vinculación posterior a crear la consulta |
| 5 | asistente/asistente.ts | Media | Mostrar el mensaje real de `ErrorGoogle`, no el genérico |
| 6 | ia/ia.service.ts | Media | Cubrir `candidates` vacíos en `conversar()` con `ErrorIa` |
| 7 | importar-exportar/pdf.ts | Baja | Normalizar a NFC antes de codificar los caracteres del PDF |
| 8 | importar-exportar/exportar-pdf.ts | Baja | Agregar `console.error` en el catch de `compartir()` |
| 9 | auth/login.ts | Baja | Agregar `console.error` en el catch de `ingresar()` |
| 10 | pacientes/ficha.ts, paciente.ts, historia.ts, importar-exportar/exportar.ts | Baja | Unificar la conversión de fecha de nacimiento en shared/fechas.ts — **resuelto** |

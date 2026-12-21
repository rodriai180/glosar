<!-- docs/code_review_solid.md -->

# Revisión de código: SOLID y clean code

Segunda pasada sobre `src/app`, hecha el 2026-12-21, con otro enfoque que la de `docs/code_review.md` (que buscaba bugs de comportamiento). Esta busca duplicación y mezcla de responsabilidades que generan fricción real al cambiar el código. No se tocó ningún archivo.

Criterio de inclusión: este proyecto pide explícitamente no sobrediseñar (`AGENTS.md`: "NUNCA sobrediseñar, SIEMPRE simplificar, SIN programación defensiva innecesaria"). Por eso acá no entra nada del estilo "esto viola DIP, agregá una interfaz" sin una consecuencia concreta. Los cinco puntos de abajo son los que generan un costo real hoy (código que ya divergió, o que un quinto caso nuevo tendría que tocar en varios lugares a la vez) y cuya solución es mover o extraer código existente, no agregar abstracciones nuevas.

## 1. El mismo esqueleto de "ocupado + error + try/catch + finally" está copiado a mano en más de una docena de componentes (resuelto)

**Dónde:** `pacientes/nuevo-paciente.ts:39-57` y, con la misma forma, en `consultas/nueva-consulta.ts`, `consultas/cerrar-consulta.ts`, `importar-exportar/importar-paciente.ts`, `importar-exportar/exportar-pdf.ts`, `calendario/agenda.ts` (dos veces), `asistente/asistente.ts`, `voz/nota-de-voz.ts`, `pacientes/paciente.ts`, `auth/login.ts`, `ia/prueba-ia.ts`, `asistente/asistente.service.ts`.

**Problema:** `plantillas/editar-plantilla.ts:72-83` ya generalizó este mismo patrón en un método privado `hacer(accion, mensaje)`, pero ningún otro de estos componentes lo usa ni usa nada parecido: cada uno volvió a escribir el mismo `signal` de ocupado, el mismo `try { await accion() } catch { console.error(); error.set(mensaje) } finally { ocupado.set(false) }`.

**Consecuencia:** ya pasó lo que este tipo de duplicación produce: dos de los diez hallazgos de `docs/code_review.md` (puntos 8 y 9) son exactamente esto — `exportar-pdf.ts` y `login.ts` son las dos copias que se olvidaron del `console.error` que el resto sí tiene. La próxima vez que haga falta ajustar este esqueleto (otro campo a loguear, otro aviso), va a hacer falta encontrar y tocar más de una docena de archivos a mano, y alguno va a volver a quedar afuera.

**Acción:** mover el `hacer()` de `EditarPlantilla` a una función compartida (por ejemplo `shared/accion.ts`, recibiendo las signals de `ocupado` y `error` como parámetros) y que los demás componentes la llamen en vez de reescribir el `try/catch`. No hace falta ninguna clase ni interfaz nueva: es la misma función que ya existe, movida a un lugar compartido.

**Hecho:** se creó `shared/accion.ts` con `conOcupado(ocupado, error, accion, mensaje)` (el `mensaje` puede ser un texto fijo o una función del error, para cubrir también el caso de `login.ts` que descarta el error de "ventana cerrada"). Se aplicó en `plantillas/editar-plantilla.ts`, `pacientes/nuevo-paciente.ts`, `consultas/nueva-consulta.ts`, `importar-exportar/importar-paciente.ts` y `auth/login.ts`: los cinco sitios cuyo manejo de ocupado/error era estructuralmente idéntico. Se dejaron afuera a propósito `cerrar-consulta.ts`, `agenda.ts`, `asistente.ts`, `nota-de-voz.ts`, `paciente.ts` y `exportar-pdf.ts`: tienen máquinas de estado o señales de doble propósito genuinamente distintas, y forzarlas al mismo helper hubiera sido la sobre-ingeniería que el proyecto pide evitar.

## 2. El helper `enContexto` está copiado y pegado, con el mismo comentario, en siete servicios (resuelto)

**Dónde:** `pacientes/pacientes.service.ts:18-21`, y de forma idéntica en `consultas/consultas.service.ts`, `plantillas/plantillas.service.ts`, `calendario/citas.service.ts`, `registro/registro.service.ts`, `auth/sesion.service.ts` e `ia/uso-ia.service.ts`.

**Problema:** cada servicio define por su cuenta `private enContexto<T>(fn: () => T) { return runInInjectionContext(this.injector, fn); }`, en vez de importar una única función.

**Consecuencia:** este es el mecanismo del que depende *toda* llamada a Firestore o Auth de la app para no perder silenciosamente el seguimiento de la tarea pendiente (documentado en `src/app/AGENTS.md`). Si alguna vez hace falta ajustarlo (agregar un manejo de error común, cambiar cómo se obtiene el injector), hay que tocarlo igual en siete lugares; y un octavo servicio nuevo tiene más chances de reinventar su propia versión (posiblemente mal) que de encontrar la que ya existe.

**Acción:** extraer una única función en `shared/contexto.ts`: `export function enContexto<T>(injector: EnvironmentInjector, fn: () => T): T { return runInInjectionContext(injector, fn); }`, y que cada servicio la llame como `enContexto(this.injector, () => ...)`. Es una función suelta, no una clase base ni ninguna abstracción nueva: solo saca la duplicación.

**Hecho:** se creó `shared/contexto.ts` y los siete servicios (`pacientes.service.ts`, `consultas.service.ts`, `plantillas.service.ts`, `citas.service.ts`, `registro.service.ts`, `sesion.service.ts`, `uso-ia.service.ts`) llaman ahora a `enContexto(this.injector, ...)` en vez de tener cada uno su propio método privado.

## 3. Resolver el nombre del paciente a partir de su id está repetido en dos lugares que no deberían necesitarlo (resuelto)

**Dónde:** `calendario/agenda.ts:203` y `asistente/asistente.service.ts:135` / `:144` (método `ejecutar`, caso `crear_cita`).

**Problema:** `CitasService.crear()` recibe `pacienteId` y además `pacienteNombre` ya resuelto, así que cada lugar que llama a `crear()` tiene que buscar primero al paciente en la lista completa y sacar `.nombre` a mano. `Agenda.agendar()` lo hace una vez y `AsistenteService.ejecutar()` lo hace de nuevo para el mismo propósito.

**Consecuencia:** un tercer lugar que agende una cita (por ejemplo, un botón "Agendar" futuro en la ficha del paciente) va a tener que repetir la misma búsqueda una vez más. Y si el criterio para mostrar el nombre cambia (por ejemplo, sacar un título o normalizar espacios), hay que acordarse de tocarlo en cada llamador en vez de en un solo lugar.

**Acción:** que `CitasService.crear()` reciba solo `pacienteId` y resuelva `pacienteNombre` él mismo, inyectando `PacientesService` (que `AsistenteService` ya usa, y que `Agenda` ya tiene disponible). Saca la búsqueda duplicada de los dos llamadores sin agregar ninguna abstracción nueva.

**Hecho:** `DatosCita` ya no lleva `pacienteNombre`; `CitasService.crear()` lo resuelve con un `nombreDe(pacienteId)` privado (y lanza si el id no existe). `Agenda.agendar()` y `AsistenteService.ejecutar()` (caso `crear_cita`) ya no hacen la búsqueda solo para eso. Se actualizaron los tests que mockeaban `CitasService.crear` (`agenda.spec.ts`, `asistente.service.spec.ts`) y el que corre contra el emulador (`citas.service.emu.spec.ts`, que ahora crea un paciente real antes de agendar).

## 4. `PlantillasService` mezcla las plantillas con la preferencia del médico, que es un dato de otro dueño (resuelto)

**Dónde:** `plantillas/plantillas.service.ts:47-49` (helper privado `medico()`) y `:83-94` (`predeterminada()` y `elegirPredeterminada()`).

**Problema:** además de hacer CRUD sobre `plantillas/{id}`, el servicio lee y escribe `medicos/{email}.plantillaPredeterminadaId`, un campo que vive en el documento del médico, no en una plantilla.

**Consecuencia:** el único otro lugar que toca `medicos/{email}` es `SesionService.estaHabilitado()` (solo para chequear que existe). Ahora hay dos servicios sin relación entre sí tocando el mismo documento por motivos distintos. Una futura pantalla de preferencias del médico (o cualquier otro dato que se agregue a `medicos/{email}`) va a tener que depender de `PlantillasService` para un campo que no tiene nada que ver con plantillas, o duplicar la referencia al documento que ya está acá.

**Acción:** mover `predeterminada()`, `elegirPredeterminada()` y el helper `medico()` de `PlantillasService` a `SesionService` (que ya es dueño de la identidad del médico), y que `PlantillasService` dependa de ese método en vez de leer `medicos/{email}` directamente. Es un movimiento de métodos, no un servicio ni una interfaz nueva.

**Hecho:** `SesionService` ahora expone `plantillaPredeterminadaId()` (el valor crudo, sin la noción de "plantilla por defecto") y `elegirPlantillaPredeterminada(valor, entidadId)`, y es dueño de `medicos/{email}`. `PlantillasService.predeterminada()` y `elegirPredeterminada()` siguen con la misma firma pública (ningún llamador externo cambió) pero delegan en `SesionService`, y son los únicos que conocen el sentinela `PLANTILLA_POR_DEFECTO.id`. Se agregó `provideRouter([])` en `plantillas.service.emu.spec.ts`, que ahora instancia `SesionService` de forma transitiva.

## 5. El tipo de `ConsultasService.importar()` repite a mano un tipo que ya existe (resuelto)

**Dónde:** `consultas/consultas.service.ts:73` (`datos: { fecha: Date; motivo: string; texto: string }`) vs. `importar-exportar/markdown.ts:3-7` (`export interface ConsultaImportada`).

**Problema:** el parámetro de `importar()` es estructuralmente igual a `ConsultaImportada`, pero está tipado de nuevo a mano en vez de importar la interfaz existente.

**Consecuencia:** como no hay ningún vínculo real entre los dos tipos (solo coinciden hoy por casualidad), si `ConsultaImportada` gana un campo nuevo (por ejemplo, para guardar el título original del markdown), el compilador no va a avisar que `ConsultasService.importar()` lo está ignorando en silencio.

**Acción:** importar `ConsultaImportada` desde `../importar-exportar/markdown` y usarlo directamente como tipo del parámetro de `importar()`, en vez del tipo inline.

**Hecho:** `ConsultasService.importar()` usa ahora `ConsultaImportada` importado de `markdown.ts` en vez del tipo inline.

## Resumen de acciones

| # | Archivo(s) | Principio | Prioridad | Acción |
| --- | --- | --- | --- | --- |
| 1 | nuevo-paciente.ts y otros 4 componentes | DRY | Alta | Mover `hacer()` de editar-plantilla.ts a un helper compartido — **resuelto** |
| 2 | 7 servicios con `enContexto` propio | DRY | Alta | Extraer `enContexto` a una única función en shared/ — **resuelto** |
| 3 | calendario/agenda.ts, asistente/asistente.service.ts | SRP | Media | Que `CitasService.crear()` resuelva el nombre del paciente, no cada llamador — **resuelto** |
| 4 | plantillas/plantillas.service.ts | SRP | Media | Mover la preferencia del médico a SesionService — **resuelto** |
| 5 | consultas/consultas.service.ts | DRY | Baja | Usar `ConsultaImportada` en vez de repetir el tipo — **resuelto** |

Todos los puntos están resueltos. `npm test` (119/119) y `npm run test:emu` (49/49) pasan completos después de los cambios.

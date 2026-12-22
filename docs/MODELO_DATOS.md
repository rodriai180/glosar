# Modelo de datos (Firestore)

Estado: v1 aprobada (parte 5). v2 aprobada el 21/12/2026 (parte 21), con los ajustes de "Decisiones tomadas".

La columna "Parte" indica en qué parte de la Fase 2 la app empieza a usar cada cambio; hasta entonces, el código sigue usando la v1. Las reglas, los tipos (src/app/shared/modelo.ts) y el seed de las colecciones nuevas ya están desde la parte 21. Lo que cambia en colecciones existentes (paciente cifrado, cita sin nombre, sin índice por nombre) ya está desde la parte 22.

## Principios

- Solo usan la app los médicos habilitados en `medicos/{email}`, con el email verificado de su cuenta de Google. Cualquier otra cuenta de Google que inicie sesión ve "Sin acceso" y las reglas le niegan todo.
- Cada paciente guarda su `ownerId` (uid del médico). Lo que está dentro de un paciente hereda el acceso del paciente; las reglas lo verifican leyendo el paciente.
- Las colecciones fuera de un paciente (plantillas, citas, uso de IA, registro, claves, guías) llevan su propio `ownerId`.
- No se borra nada clínico: ni pacientes, ni consultas, ni mensajes de consultas cerradas, ni medicación o paraclínica de consultas cerradas, ni el registro de accesos. Un error de carga se corrige con una anulación que apunta al registro original.
- Las fechas de creación las pone el servidor (`serverTimestamp()`) y las reglas exigen que coincidan con la hora del pedido.
- v2: lo que identifica al paciente (nombre, documento, datos de contacto) y los adjuntos se guardan cifrados en el celular con la clave de la médica. El texto clínico queda sin cifrar para poder mandarlo a la IA, pero seudonimizado: con marcadores como `[PACIENTE]` o `[DOCUMENTO]` en lugar de los datos reales (parte 23).
- v2: marcadores de la seudonimización: `[PACIENTE]` (nombre completo), `[PACIENTE_1]`, `[PACIENTE_2]`... (cada palabra suelta del nombre, en orden; en pantalla vuelve esa palabra), `[DOCUMENTO]` (con o sin puntos ni guiones), `[TELEFONO]`, `[EMAIL]`, `[DIRECCION]`, y `[NOMBRE]` (cualquier persona en una nota de voz; queda así en pantalla). Se aplican en PacientesService y ConsultasService, al guardar y al leer.
- v2: las fechas sin hora (nacimiento, inicio de un fármaco, fecha de un estudio) se guardan como texto `AAAA-MM-DD`, para que la zona horaria no corra el día.

## Formato cifrado

Un campo cifrado es de tipo `Bytes` de Firestore: los 12 bytes del IV aleatorio seguidos del texto cifrado con AES-GCM 256 (incluye la etiqueta de 16 bytes). Cada campo tiene su propio IV. Si el contenido tiene varios datos, se cifra el JSON. Se usa `Bytes` y no base64 porque base64 ocupa un tercio más, y los trozos de los adjuntos tienen que entrar en el límite de 1 MiB por documento.

## Colecciones

```
medicos/{email}
claves/{uid}                                                          v2: clave de datos envuelta
pacientes/{pacienteId}
pacientes/{pacienteId}/mensajes/{mensajeId}                           chat general del paciente
pacientes/{pacienteId}/consultas/{consultaId}
pacientes/{pacienteId}/consultas/{consultaId}/mensajes/{mensajeId}    chat de la consulta
pacientes/{pacienteId}/medicacion/{eventoId}                          v2: eventos de medicación
pacientes/{pacienteId}/paraclinica/{resultadoId}                      v2: resultados de estudios
pacientes/{pacienteId}/adjuntos/{adjuntoId}                           v2: metadatos de fotos y PDF
pacientes/{pacienteId}/adjuntos/{adjuntoId}/trozos/{indice}           v2: contenido cifrado en trozos
pacientes/{pacienteId}/pendientes/{pendienteId}                       v2: preguntas para la próxima consulta
plantillas/{plantillaId}
citas/{citaId}
usoIa/{uid}_{fecha}
registro/{entradaId}
guias/{guiaId}                                                        v2: guías clínicas
guias/{guiaId}/fragmentos/{fragmentoId}                               v2: secciones de cada guía
```

### medicos/{email}

Lista de médicos habilitados. El id del documento es el email de la cuenta de Google, así se puede habilitar a alguien antes de que inicie sesión. Se carga a mano (consola de Firebase o script puntual); en los emuladores lo carga el seed.

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| nombre | string | | |
| email | string | | |
| plantillaPredeterminadaId | string o null | v1; deja de usarse | |
| plantillasPorTipo | mapa tipo de historia → plantillaId | plantilla que se propone al abrir una consulta de ese tipo; si falta un tipo, la del código | 24 |

### claves/{uid} (v2, parte 22)

Clave de datos de la médica, envuelta dos veces. La clave de datos es aleatoria (AES-GCM 256) y nunca se guarda en claro: vive solo en memoria mientras la app está desbloqueada.

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | igual al id |
| frase | Envoltorio | la clave de datos cifrada con la clave derivada de la frase secreta |
| recuperacion | Envoltorio | la clave de datos cifrada con la clave derivada del código de recuperación |
| creado | timestamp | |
| actualizado | timestamp | cambio de frase o uso del código |

`Envoltorio`: `{ sal: Bytes (16), iteraciones: number (600.000), claveEnvuelta: Bytes (IV + clave cifrada con AES-GCM) }`. La derivación es PBKDF2-SHA256 con esa sal y esas iteraciones.

- Con una frase incorrecta falla la etiqueta de AES-GCM, y eso alcanza para decir "frase incorrecta": no hace falta guardar un hash de la frase.
- El código de recuperación es de un solo uso. Después de usarlo, la médica crea una frase nueva y la app genera un código nuevo; los dos envoltorios se reemplazan en la misma escritura.
- Si la médica pierde la frase y el código, los datos cifrados no se recuperan. Se le avisa al crear la frase.
- Provisorio (22/12/2026): mientras la médica no crea su frase, `frase` envuelve la clave con una frase fija del código (`FRASE_PROVISORIA`) con `iteraciones: 1`, que es lo que la distingue de una frase real, y la app se abre sola. Al crear la frase en Configuración se reemplazan los dos envoltorios; los campos no cambian.

### pacientes/{pacienteId}

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| ownerId | string | uid del médico dueño | |
| datos | Bytes (cifrado) | JSON `{ nombre, documento, fechaNacimiento, telefono, email, direccion }`; ver abajo | 22 |
| creado | timestamp | | |

Los campos en claro de la v1 (`nombre`, `documento`, `fechaNacimiento`, `telefono`) desaparecen en la parte 22, y las reglas no permiten volver a guardarlos.

`datos` descifrado:
- `nombre`: nombre y apellido.
- `documento`: tal como se escribe.
- `fechaNacimiento`: `AAAA-MM-DD` o null.
- `telefono`, `email`, `direccion`: string o null. `email` y `direccion` son nuevos, para que la seudonimización también los reemplace (parte 23).

La lista, el orden alfabético y la búsqueda (parte 7) se hacen en el cliente sobre los datos ya descifrados. Por eso se va el índice `ownerId, nombre`.

### pacientes/{pacienteId}/mensajes/{mensajeId}

Chat general del paciente: preguntas, resúmenes y respuestas de la IA. Sin cambios de campos; desde la parte 23, el texto se guarda seudonimizado.

| Campo | Tipo | Notas |
| --- | --- | --- |
| autor | `medica` o `ia` | |
| texto | string | seudonimizado (parte 23) |
| creado | timestamp | |

### pacientes/{pacienteId}/consultas/{consultaId}

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| fecha | timestamp | fecha y hora de la consulta | |
| tipo | `Primera vez`, `Control`, `Urgencia` u `Otra` | se mantiene: es otro eje que el tipo de historia | |
| tipoHistoria | `Geriatría (VGI)`, `Seguimiento geriátrico`, `Medicina interna` o `Emergencia` | no existe en las consultas de la v1. "Nueva consulta" lo preselecciona con el de la última consulta del paciente que lo tenga | 24 |
| plantilla | PlantillaCopia | copia de la plantilla elegida al abrir; no existe en la v1 | 24 |
| motivo | string | seudonimizado (parte 23) | |
| estado | `abierta` o `cerrada` | | |
| cerrada | timestamp o null | cuándo se cerró | |
| seccionesCubiertas | string[] | títulos de las secciones con información; los marca la transcripción de cada nota de voz o la médica a mano | 26 |
| informe | Informe o null | ver abajo | 24 |
| creado | timestamp | | |

`PlantillaCopia`: `{ id, nombre, secciones: Seccion[] }`. Se copia al abrir para que editar la plantilla después no cambie una consulta en curso ni sus faltantes.

`Informe` v2: `{ plantillaId, plantillaNombre, secciones: InformeSeccion[], confirmado: timestamp }`.
- `InformeSeccion`: `{ titulo, campos: InformeCampo[] }`.
- `InformeCampo`: `{ nombre, tipo, escala?, valor }`, donde `valor` depende del tipo:
  - `texto`: un string.
  - `lista`: un array de strings.
  - `escala`: un array con la respuesta de cada ítem (number o null si no se evaluó).
- El puntaje y su interpretación se calculan en el código a partir de las respuestas; no se guardan ni los escribe la IA.

Los informes de la v1 tienen `texto` en lugar de `secciones` y siguen así. La app los muestra como una sección con un único campo de texto. Lo mismo para las consultas importadas desde markdown (parte 16): se crean cerradas, con tipo `Otra`, el texto importado en `informe.texto`, `plantillaId` en null y `plantillaNombre` `Importado`. El texto anterior a la primera fecha queda como un mensaje de la médica en el chat general del paciente.

### pacientes/{pacienteId}/consultas/{consultaId}/mensajes/{mensajeId}

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| autor | `medica` o `ia` | | |
| origen | `texto`, `voz` o `vivo` | voz = nota de voz; vivo = tramo del modo en vivo | 28 |
| texto | string | seudonimizado (parte 23) | |
| posterior | boolean | true = nota posterior al cierre | |
| creado | timestamp | | |

### Anulaciones (medicación y paraclínica)

Lo confirmado en una consulta cerrada no se modifica ni se borra. Si hubo un error de carga, se agrega una anulación en la misma colección: `{ tipo: 'anulacion', anulaId, consultaId, creado }`.
- `anulaId` es el id del registro original; `consultaId`, el del original.
- El registro anulado no cuenta para la medicación actual ni para los gráficos, pero sigue en el historial, marcado como anulado.
- Si hay que cargar el dato correcto, se agrega un registro nuevo.
- En el registro de accesos, los eventos creados al cerrar quedan bajo la entrada del cierre (`cerrar`, `consulta`), porque van en el mismo lote; una anulación se registra como `crear` con entidad `medicacion` o `paraclinica` y el id de la anulación.

Mientras la consulta está abierta, lo cargado en ella se edita o se borra directamente.

### pacientes/{pacienteId}/medicacion/{eventoId} (v2, parte 25)

Un documento por inicio, cambio o suspensión de un fármaco, o por una anulación. Se crean al confirmar el informe, después de que la médica acepta o corrige cada evento. La medicación actual se calcula en el cliente recorriendo los eventos por fecha, sin los anulados.

| Campo | Tipo | Notas |
| --- | --- | --- |
| tipo | `inicio`, `cambio`, `suspension` o `anulacion` | una anulación lleva solo `anulaId`, `consultaId` y `creado` |
| farmaco | string | el que empieza, el que queda después del cambio o el que se suspende |
| dosis | string o null | "10 mg cada 12 horas" |
| farmacoAnterior | string o null | solo en `cambio` (igual a `farmaco` si cambia solo la dosis) |
| dosisAnterior | string o null | solo en `cambio` |
| fecha | string `AAAA-MM-DD` | desde cuándo rige (FI); por defecto, la fecha de la consulta |
| motivo | string o null | seudonimizado (parte 23) |
| consultaId | string | consulta de la que salió |
| creado | timestamp | |

### pacientes/{pacienteId}/paraclinica/{resultadoId} (v2, parte 25)

Un documento por valor de un estudio, o por una anulación. Salen del informe (parte 25) o de un adjunto (parte 27), siempre confirmados por la médica.

| Campo | Tipo | Notas |
| --- | --- | --- |
| tipo | `resultado` o `anulacion` | una anulación lleva solo `anulaId`, `consultaId` y `creado` |
| estudio | string | nombre corto y uniforme ("HbA1c", "Creatinina"), para agrupar en el gráfico |
| valor | number o string | number cuando es numérico (va al gráfico); string para "negativo", etc. |
| unidad | string o null | |
| fecha | string `AAAA-MM-DD` | fecha del estudio, no la de la consulta |
| consultaId | string | consulta en la que se cargó |
| adjuntoId | string o null | si salió de un adjunto |
| creado | timestamp | |

### pacientes/{pacienteId}/adjuntos/{adjuntoId} (v2, parte 27)

Metadatos de una foto (ya tapada y comprimida) o de un PDF. El contenido va cifrado en la subcolección `trozos`, porque Firestore no admite documentos de más de 1 MiB y en el plan Spark no hay Storage.

| Campo | Tipo | Notas |
| --- | --- | --- |
| consultaId | string | consulta en la que se adjuntó |
| tipo | `foto` o `pdf` | |
| mime | string | `image/jpeg` o `application/pdf` |
| tamano | number | bytes del archivo sin cifrar; como máximo 5 MB |
| trozos | number | cantidad de trozos |
| titulo | string | "Hemograma"; sin datos identificables ni el nombre del archivo original |
| fechaEstudio | string `AAAA-MM-DD` o null | |
| creado | timestamp | |

`trozos/{indice}`: `{ datos: Bytes }`. El id es el número de orden (`0`, `1`, ...). Cada trozo se cifra por separado, con su propio IV, y pesa menos de 900 kB. El adjunto se escribe en un solo lote: los metadatos y todos sus trozos (870 kB sin cifrar cada uno: como máximo 6 por los 5 MB).

### pacientes/{pacienteId}/pendientes/{pendienteId} (v2, parte 26)

Preguntas o tareas para la próxima consulta, creadas por la médica o por la IA a partir del dictado.

| Campo | Tipo | Notas |
| --- | --- | --- |
| texto | string | seudonimizado (parte 23) |
| autor | `medica` o `ia` | |
| consultaOrigenId | string | |
| estado | `pendiente`, `hecho` o `descartado` | descartado: para los que la IA creó de más |
| consultaCierreId | string o null | consulta en la que se marcó hecho o descartado |
| creado | timestamp | |

### plantillas/{plantillaId}

Plantillas propias. Las plantillas de los tipos de historia viven en el código (src/app/plantillas/tipos.ts, ids `tipo-vgi`, `tipo-seguimiento`, `tipo-medicina-interna`, `tipo-emergencia`) y no se guardan en Firestore; esos ids pueden aparecer en `plantillasPorTipo`, en `PlantillaCopia.id` y en `Informe.plantillaId`. VGI sale de docs/ejemplos/VGI_Anamnesis.md; Seguimiento geriátrico, Medicina interna y Emergencia son provisorias.

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| ownerId | string | | |
| nombre | string | | |
| tipoHistoria | tipo de historia o null | null = se puede usar en cualquier tipo | 24 |
| secciones | Seccion[] | | 24 |
| contenido | string | solo en plantillas de la v1; se abren como una sección y al guardarlas pasan a `secciones` | |
| creado | timestamp | | |

- `Seccion`: `{ titulo, instruccion, campos: Campo[] }`. La `instruccion` le dice a la IA qué buscar en esa sección. Una sección sin campos es un único campo de texto con el título de la sección.
- `Campo`: `{ nombre, tipo: 'texto' | 'lista' | 'escala', escala? }`.
- `escala`: `lawton`, `barthel`, `pfeiffer` o `yesavage`. Los ítems, los puntos y los rangos de interpretación de cada escala están en el código, no en Firestore.

Ejemplo, la sección 4 de la VGI: `{ titulo: 'Valoración funcional', instruccion: 'Actividades avanzadas, instrumentales y básicas, declinación funcional, caídas y estado sensorial', campos: [AAVD (texto), AIVD (escala lawton), ABVD (escala barthel), Declinación funcional (texto), Caídas (texto), Sensorial (texto)] }`.

### citas/{citaId}

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| ownerId | string | | |
| pacienteId | string | | |
| pacienteNombre | string | v1: copia en claro; se elimina | 22 |
| inicio | timestamp | | |
| duracionMinutos | number | por defecto 30 | |
| consultaId | string o null | se completa al abrir la consulta desde la cita | |
| googleEventId | string o null | id del evento en Google Calendar | |

Desde la parte 22, la agenda saca el nombre de la lista de pacientes ya descifrada. Cancelar una cita la borra (y borra el evento en Google). La sincronización va de la app a Google, en un solo sentido. Desde la parte 22, el evento lleva solo las iniciales y la hora ("Consulta M. P."); hasta entonces, el nombre.

### usoIa/{uid}_{fecha}

Sin cambios. Un documento por médico y día. `fecha` es `AAAA-MM-DD` en hora del Pacífico, que es cuando se reinicia la cuota de Gemini.

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | |
| fecha | string | |
| llamadas | number | se crea en 1 y solo sube de a 1 |

### registro/{entradaId}

| Campo | Tipo | Notas | Parte |
| --- | --- | --- | --- |
| ownerId | string | dueño de los datos accedidos | |
| usuarioId | string | quién hizo la acción (en el MVP, el mismo médico) | |
| accion | `ver`, `crear`, `editar`, `cerrar`, `borrar`, `exportar` o `importar` | cada cambio se guarda en el mismo lote que su entrada | |
| entidad | `paciente`, `consulta`, `cita`, `plantilla`; v2: `clave`, `medicacion`, `paraclinica`, `adjunto`, `pendiente`, `guia` | | 21 |
| entidadId | string | | |
| pacienteId | string o null | para filtrar el registro por paciente | |
| fecha | timestamp | | |

### guias/{guiaId} (v2, parte 29)

Guías clínicas que carga la médica. No son datos de pacientes, así que no se cifran.

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | |
| nombre | string | |
| sociedad | string | AHA, ESC, etc. |
| anio | number | año de publicación, para elegir primero las más recientes |
| especialidad | string | |
| fragmentos | number | cantidad de fragmentos |
| creado | timestamp | |

`fragmentos/{fragmentoId}`: `{ orden: number, seccion: string, texto: string }`. Un fragmento por sección de la guía (o por parte de una sección larga). La búsqueda por palabras clave se hace en el cliente sobre los fragmentos de las guías elegidas por año.

## Reglas de seguridad

| Colección | Leer | Crear | Modificar | Borrar |
| --- | --- | --- | --- | --- |
| medicos | el propio documento (por email) | no (consola) | solo `plantillaPredeterminadaId` y `plantillasPorTipo` del propio | no |
| claves (v2) | dueño, id = uid | dueño, id = uid | dueño, solo `frase`, `recuperacion` y `actualizado` | no |
| pacientes | dueño | médico, con `ownerId` propio; v2: sin campos en claro (`nombre`, `documento`, `fechaNacimiento`, `telefono`) | dueño, sin cambiar `ownerId`; v2: el resultado no puede tener campos en claro | no |
| mensajes del paciente | dueño del paciente | dueño del paciente | no | no |
| consultas | dueño del paciente | dueño del paciente | solo si está abierta; pasar a cerrada la congela | no |
| mensajes de consulta | dueño del paciente | consulta abierta: mensajes normales; cerrada: solo notas posteriores | solo si la consulta está abierta | solo si la consulta está abierta |
| medicacion (v2) | dueño del paciente | dueño del paciente, con `consultaId` de una consulta del paciente; una anulación, con `anulaId` de un registro existente | solo si esa consulta está abierta, sin cambiar `tipo`, `consultaId`, `anulaId` ni `creado` | solo si esa consulta está abierta |
| paraclinica (v2) | dueño del paciente | ídem | ídem | ídem |
| adjuntos (v2) | dueño del paciente | dueño del paciente, con `consultaId` de una consulta del paciente; `tamano` de 5 MB como máximo | solo `titulo` y `fechaEstudio`, si la consulta está abierta | solo si la consulta está abierta |
| trozos (v2) | dueño del paciente | dueño del paciente, si existe el adjunto (`getAfter`, mismo lote); `datos` de menos de 900 kB | no | solo si la consulta del adjunto está abierta |
| pendientes (v2) | dueño del paciente | dueño del paciente, con estado `pendiente` | solo `estado` (de `pendiente` a `hecho` o `descartado`) y `consultaCierreId` | no |
| plantillas | dueño | médico, con `ownerId` propio | dueño | dueño |
| citas | dueño | médico, con `ownerId` propio; v2: sin `pacienteNombre` | dueño, sin cambiar `ownerId`; v2: sin `pacienteNombre` | dueño |
| usoIa | dueño, por el id `{uid}_{fecha}` (también si todavía no existe) | en 1, con id `{uid}_{fecha}` | solo `llamadas` + 1 | no |
| registro | dueño | médico, con `usuarioId` propio y fecha del servidor | no | no |
| guias (v2) | dueño | médico, con `ownerId` propio | dueño | dueño |
| fragmentos (v2) | dueño de la guía | dueño de la guía | no | dueño de la guía |

Además, en todas: "dueño" y "médico" exigen que el usuario esté en `medicos/{email}` con el email verificado. Las fechas de creación (`creado`, `fecha` del registro) deben ser la hora del servidor.

La medicación y la paraclínica se crean en general al cerrar la consulta, en el mismo lote que el cierre, así que quedan fijas desde el primer momento; un error se corrige con una anulación. Lo que sale de un adjunto en una consulta abierta se corrige directamente mientras siga abierta. Las reglas usan `existsAfter` y `getAfter` para aceptar escrituras que dependen de otra del mismo lote (consulta o adjunto nuevos).

## Índices compuestos

| Colección | Campos | Para |
| --- | --- | --- |
| pacientes | ownerId, nombre | v1: lista ordenada; se elimina en la parte 22 (el orden pasa al cliente) |
| plantillas | ownerId, nombre | lista de plantillas |
| citas | ownerId, inicio | agenda del día y de la semana |
| registro | ownerId, fecha desc | registro completo |
| registro | ownerId, pacienteId, fecha desc | registro de un paciente |
| guias | ownerId, anio desc | guías más recientes primero |

Consultas, mensajes, eventos, resultados, adjuntos y pendientes se leen completos por paciente, ordenados por un solo campo (índices simples, que Firestore crea solo). Los pendientes abiertos se filtran en el cliente.

## Datos existentes

Las plantillas e informes de la v1 se leen con adaptadores (una sección), sin migrar. Los pacientes de la v1 no se migran: en la parte 22 se borran los datos de prueba de producción y se cargan pacientes inventados, ya cifrados. No hay código de migración.

## Decisiones tomadas (21/12/2026)

- Google Calendar: el evento lleva solo las iniciales del paciente y la hora ("Consulta M. P."), desde la parte 22.
- Pacientes de producción: no se migran. Se borran los datos de prueba y se cargan datos inventados ya cifrados.
- Se mantienen el tipo de consulta y el tipo de historia. El tipo de historia viene preseleccionado con el último usado para ese paciente.
- La medicación y la paraclínica confirmadas no se modifican. Se corrigen con una anulación ("error de carga") que referencia al registro original; lo anulado no cuenta para la medicación actual ni para los gráficos, pero se ve en el historial. Lo cargado en una consulta abierta se edita.

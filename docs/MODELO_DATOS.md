# Modelo de datos (Firestore)

Estado: aprobado por el usuario.

## Principios

- Solo usan la app los médicos habilitados en `medicos/{email}`, con el email verificado de su cuenta de Google. Cualquier otra cuenta de Google que inicie sesión ve "Sin acceso" y las reglas le niegan todo.
- Cada paciente guarda su `ownerId` (uid del médico). Lo que está dentro de un paciente (mensajes y consultas) hereda el acceso del paciente; las reglas lo verifican leyendo el paciente.
- Las colecciones fuera de un paciente (plantillas, citas, uso de IA, registro) llevan su propio `ownerId`.
- No se borra nada clínico: ni pacientes, ni consultas, ni mensajes de consultas cerradas, ni el registro de accesos.
- Las fechas de creación las pone el servidor (`serverTimestamp()`) y las reglas exigen que coincidan con la hora del pedido.

## Colecciones

```
medicos/{email}
pacientes/{pacienteId}
pacientes/{pacienteId}/mensajes/{mensajeId}                          chat general del paciente
pacientes/{pacienteId}/consultas/{consultaId}
pacientes/{pacienteId}/consultas/{consultaId}/mensajes/{mensajeId}   chat de la consulta
plantillas/{plantillaId}
citas/{citaId}
usoIa/{uid}_{fecha}
registro/{entradaId}
```

### medicos/{email}

Lista de médicos habilitados. El id del documento es el email de la cuenta de Google, así se puede habilitar a alguien antes de que inicie sesión. Se carga a mano (consola de Firebase o script puntual); en los emuladores lo carga el seed.

| Campo | Tipo | Notas |
| --- | --- | --- |
| nombre | string | |
| email | string | |
| plantillaPredeterminadaId | string o null | null = plantilla por defecto de la app |

### pacientes/{pacienteId}

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | uid del médico dueño |
| nombre | string | nombre y apellido |
| documento | string | tal como se escribe; la búsqueda ignora puntos y guiones |
| fechaNacimiento | string o null | `AAAA-MM-DD` |
| telefono | string o null | |
| creado | timestamp | |

La búsqueda (parte 7) filtra en el cliente la lista de pacientes del médico, así que no hace falta guardar campos normalizados.

### pacientes/{pacienteId}/mensajes/{mensajeId}

Chat general del paciente: preguntas, resúmenes y respuestas de la IA.

| Campo | Tipo | Notas |
| --- | --- | --- |
| autor | `medica` o `ia` | |
| texto | string | |
| creado | timestamp | |

### pacientes/{pacienteId}/consultas/{consultaId}

| Campo | Tipo | Notas |
| --- | --- | --- |
| fecha | timestamp | fecha y hora de la consulta |
| tipo | `Primera vez`, `Control`, `Urgencia` u `Otra` | |
| motivo | string | |
| estado | `abierta` o `cerrada` | |
| cerrada | timestamp o null | cuándo se cerró |
| informe | objeto o null | ver abajo |
| creado | timestamp | |

`informe`: `{ texto: string, plantillaId: string o null, plantillaNombre: string, confirmado: timestamp }`. Hay un informe por consulta y se guarda dentro de ella al cerrarla, después de que la médica lo revisa. Las consultas importadas desde markdown (parte 16) se crean cerradas, con tipo `Otra`, el texto importado en `informe.texto`, `plantillaId` en null y `plantillaNombre` `Importado`. El texto anterior a la primera fecha queda como un mensaje de la médica en el chat general del paciente.

### pacientes/{pacienteId}/consultas/{consultaId}/mensajes/{mensajeId}

| Campo | Tipo | Notas |
| --- | --- | --- |
| autor | `medica` o `ia` | |
| origen | `texto` o `voz` | voz = transcripción de una nota de voz |
| texto | string | |
| posterior | boolean | true = nota posterior al cierre |
| creado | timestamp | |

### plantillas/{plantillaId}

Plantillas propias. La plantilla por defecto vive en el código (id `por-defecto`) y no se guarda en Firestore.

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | |
| nombre | string | |
| contenido | string | secciones del informe en texto |
| creado | timestamp | |

### citas/{citaId}

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | |
| pacienteId | string | |
| pacienteNombre | string | copia, para la agenda y Google Calendar |
| inicio | timestamp | |
| duracionMinutos | number | por defecto 30 |
| consultaId | string o null | se completa al abrir la consulta desde la cita |
| googleEventId | string o null | id del evento en Google Calendar |

Cancelar una cita la borra (y borra el evento en Google). La sincronización va de la app a Google, en un solo sentido, y el evento lleva solo el nombre del paciente y la hora.

### usoIa/{uid}_{fecha}

Un documento por médico y día. `fecha` es `AAAA-MM-DD` en hora del Pacífico, que es cuando se reinicia la cuota de Gemini.

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | |
| fecha | string | |
| llamadas | number | se crea en 1 y solo sube de a 1 |

### registro/{entradaId}

| Campo | Tipo | Notas |
| --- | --- | --- |
| ownerId | string | dueño de los datos accedidos |
| usuarioId | string | quién hizo la acción (en el MVP, el mismo médico) |
| accion | `ver`, `crear`, `editar`, `cerrar`, `borrar`, `exportar` o `importar` | cada cambio se guarda en el mismo lote que su entrada |
| entidad | `paciente`, `consulta`, `cita` o `plantilla` | |
| entidadId | string | |
| pacienteId | string o null | para filtrar el registro por paciente |
| fecha | timestamp | |

## Reglas de seguridad

| Colección | Leer | Crear | Modificar | Borrar |
| --- | --- | --- | --- | --- |
| medicos | el propio documento (por email) | no (consola) | solo `plantillaPredeterminadaId` del propio | no |
| pacientes | dueño | médico, con `ownerId` propio | dueño, sin cambiar `ownerId` | no |
| mensajes del paciente | dueño del paciente | dueño del paciente | no | no |
| consultas | dueño del paciente | dueño del paciente | solo si está abierta; pasar a cerrada la congela | no |
| mensajes de consulta | dueño del paciente | consulta abierta: mensajes normales; cerrada: solo notas posteriores | solo si la consulta está abierta | solo si la consulta está abierta |
| plantillas | dueño | médico, con `ownerId` propio | dueño | dueño |
| citas | dueño | médico, con `ownerId` propio | dueño | dueño |
| usoIa | dueño, por el id `{uid}_{fecha}` (también si todavía no existe) | en 1, con id `{uid}_{fecha}` | solo `llamadas` + 1 | no |
| registro | dueño | médico, con `usuarioId` propio y fecha del servidor | no | no |

Además, en todas: "dueño" y "médico" exigen que el usuario esté en `medicos/{email}` con el email verificado. Las fechas de creación (`creado`, `fecha` del registro) deben ser la hora del servidor.

## Índices compuestos

| Colección | Campos | Para |
| --- | --- | --- |
| pacientes | ownerId, nombre | lista de pacientes ordenada |
| plantillas | ownerId, nombre | lista de plantillas |
| citas | ownerId, inicio | agenda del día y de la semana |
| registro | ownerId, fecha desc | registro completo |
| registro | ownerId, pacienteId, fecha desc | registro de un paciente |

Consultas por fecha y mensajes por fecha de creación usan índices simples, que Firestore crea solo.

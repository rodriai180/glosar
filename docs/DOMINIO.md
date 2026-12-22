# Modelo de dominio

El negocio en palabras de la médica. Sin tecnología: nada de colecciones, pantallas ni servicios. De acá salen los nombres del código y MODELO_DATOS.md.

## Glosario

| Término | Qué es | No confundir con |
|---|---|---|
| Médica | Quien usa la app y es dueña de sus pacientes. Tiene que estar habilitada | Paciente |
| Paciente | Persona atendida; funciona como un proyecto con su chat y sus consultas | Cita |
| Consulta | Un encuentro con el paciente: fecha, tipo, tipo de historia, motivo y sus notas | Cita (la reserva en la agenda) |
| Tipo de consulta | Primera vez, Control, Urgencia u Otra | Tipo de historia |
| Tipo de historia | Geriatría (VGI), Seguimiento geriátrico, Medicina interna o Emergencia; define la plantilla | Tipo de consulta |
| Chat general | Conversación sobre todo el paciente: notas, resúmenes y preguntas a la IA | Chat de la consulta |
| Nota | Texto de la médica en un chat: escrita, de voz (transcrita) o tramo en vivo | Nota posterior |
| Nota posterior | Nota agregada a una consulta ya cerrada | Nota |
| Modo en vivo | Grabación de la consulta en tramos de 60 segundos que se transcriben solos | Nota de voz |
| Plantilla | Secciones del informe, cada una con su instrucción y sus campos (texto, lista o escala) | Informe |
| Escala | Lawton y Brody, Barthel, Pfeiffer o Yesavage; el puntaje lo calcula la app | |
| Informe | Lo que se genera al cerrar la consulta con la plantilla y la médica confirma | Resumen |
| Resumen | Texto plano sobre todo el paciente, pedido en el chat general | Informe |
| Sección cubierta / faltante | Sección de la plantilla con o sin información en la consulta | Pendiente |
| Pendiente | Pregunta o tarea para la próxima consulta del paciente | Sección faltante |
| Medicación | Eventos de un fármaco: inicio, cambio o suspensión, con fecha y motivo | Paraclínica |
| Paraclínica | Resultados de estudios: estudio, valor, unidad y fecha | Adjunto |
| Anulación | Marca que deja sin efecto un evento confirmado por error de carga, sin borrarlo | Borrar |
| Adjunto | Foto (tapada) o PDF de un estudio, guardado cifrado | Paraclínica |
| Guía | Guía clínica que carga la médica: nombre, sociedad, año y especialidad | Plantilla |
| Fragmento | Sección de una guía; lo único de una guía que ve la IA | |
| Sugerencia | Propuesta clínica sacada de un fragmento de guía, siempre con cita | Diagnóstico (la IA no diagnostica) |
| Cita | Turno agendado de un paciente, con hora y duración | Consulta |
| Registro de accesos | Quién vio o cambió qué y cuándo | |
| Uso de IA | Llamadas a la IA del día, con límite | |
| Frase secreta | Frase de la médica que protege la clave de sus datos | Contraseña de Google |
| Código de recuperación | Código de un solo uso para recuperar la clave si olvida la frase | |
| Seudónimo | Marcador ([PACIENTE], [DOCUMENTO]...) que reemplaza un dato identificable antes de ir a la IA | |

## Conceptos y relaciones

```mermaid
classDiagram
  class Medica["Médica"]
  class Paciente
  class Consulta
  class Nota
  class Informe
  class Plantilla
  class Medicacion["Medicación"]
  class Paraclinica["Paraclínica"]
  class Adjunto
  class Pendiente
  class Cita
  class Guia["Guía"]
  class Fragmento
  Medica "1" --> "*" Paciente : atiende
  Medica "1" --> "*" Plantilla : crea
  Medica "1" --> "*" Guia : carga
  Medica "1" --> "*" Cita : agenda
  Paciente "1" --> "*" Consulta : tiene
  Paciente "1" --> "*" Nota : chat general
  Consulta "1" --> "*" Nota : chat de la consulta
  Consulta "1" --> "0..1" Informe : al cerrar
  Consulta "*" --> "1" Plantilla : copia al abrir
  Consulta "1" --> "*" Medicacion : origen
  Consulta "1" --> "*" Paraclinica : origen
  Consulta "1" --> "*" Adjunto : se adjunta en
  Consulta "1" --> "*" Pendiente : origen
  Adjunto "1" --> "*" Paraclinica : resultados
  Cita "*" --> "1" Paciente : de
  Cita "0..1" --> "0..1" Consulta : abre
  Guia "1" --> "*" Fragmento : se parte en
```

| Concepto | Datos que importan | De quién es | Fase |
|---|---|---|---|
| Paciente | nombre, documento, nacimiento, teléfono, email, dirección (cifrados) | médica | MVP |
| Consulta | fecha, tipo, tipo de historia, motivo, plantilla, secciones cubiertas, informe | paciente | MVP |
| Nota | autor (médica o IA), origen (texto, voz, en vivo), posterior, texto seudonimizado | consulta o paciente | MVP |
| Plantilla | nombre, tipo de historia, secciones | médica (las de cada tipo vienen con la app) | MVP |
| Medicación | tipo, fármaco, dosis, anterior, fecha de inicio, motivo, consulta | paciente | Fase 2 |
| Paraclínica | estudio, valor, unidad, fecha del estudio, consulta, adjunto | paciente | Fase 2 |
| Adjunto | tipo, título, fecha del estudio, contenido cifrado (5 MB máx.) | paciente | Fase 2 |
| Pendiente | texto, autor, consulta de origen, estado | paciente | Fase 2 |
| Guía | nombre, sociedad, año, especialidad, fragmentos | médica | Fase 2 |
| Cita | paciente, inicio, duración (30 min por defecto), consulta, evento de Google | médica | MVP |
| Registro de accesos | acción, entidad, paciente, fecha | médica | MVP |

## Estados

| Concepto | Estados | Qué lo hace cambiar | ¿Vuelve atrás? |
|---|---|---|---|
| Consulta | abierta > cerrada | la médica confirma el informe (botón o por voz) | no |
| Pendiente | pendiente > hecho o descartado | la médica lo marca en una consulta | no |
| Medicación, paraclínica | confirmado > anulado | la médica anula un error de carga | no |
| Clave de la médica | provisoria > con frase | la médica crea su frase en Configuración | no |
| Clave en el celular | bloqueada > desbloqueada | frase o código; se bloquea al salir, recargar o tras 30 minutos sin uso | sí |
| Cita | agendada > cancelada (se borra) | la médica la cancela | no |

## Reglas de negocio

| # | Regla | Ejemplo que la cumple | Ejemplo que la rompe |
|---|---|---|---|
| R1 | Solo usan la app las médicas habilitadas | medica@glosar.test entra | una cuenta de Google cualquiera ve sus datos |
| R2 | Cada médica ve y cambia solo sus pacientes y lo que cuelga de ellos | ve sus 3 pacientes | lee una consulta de otra médica |
| R3 | Una consulta cerrada no se edita: solo admite notas posteriores | agrega "llamó, mejoró la cefalea" | cambia el motivo después del cierre |
| R4 | Nada clínico se borra; lo confirmado con error se anula y queda en el historial | HbA1c 68 % anulada, sigue en el historial marcada como anulada | borrar ese resultado |
| R5 | Lo que identifica al paciente se guarda solo cifrado, con una clave que tiene solo la médica | el nombre no se lee en la base | el documento se lee en la base |
| R6 | A la IA no llega ningún dato identificable del paciente | "[PACIENTE] refiere cefaleas" | "María López refiere cefaleas" |
| R7 | A Google Calendar solo van las iniciales y la hora | "Consulta M. L." | "María López, control de presión" |
| R8 | Los audios no se guardan: solo su transcripción | queda el texto de la nota | queda el audio |
| R9 | Lo que la IA genera o extrae no se guarda sin confirmación de la médica (salvo pendientes del dictado y secciones cubiertas; ver Dudas abiertas) | el informe espera la revisión | un evento de medicación se guarda solo |
| R10 | La IA no diagnostica; los puntajes de escalas los calcula la app | Barthel 60 calculado por la app | la IA escribe "deterioro moderado" como puntaje |
| R11 | Una sugerencia o respuesta "según las guías" sin cita válida a un fragmento se descarta; sin fragmentos sobre el tema no se llama a la IA | "Sugerencia según AHA 2026, sección X" | una sugerencia sin guía |
| R12 | Primero se usan las guías de 2025 en adelante; si no hay sobre el tema, un año atrás por vez | con guías 2026 y 2019 del tema, solo la de 2026 | se manda la de 2019 |
| R13 | Uso de IA con límite diario (500), que se reinicia a la medianoche del Pacífico; al agotarse no se llama | aviso al 80 %, mensaje claro en 500 | la llamada 501 sale |
| R14 | Todo cambio queda en el registro de accesos, que no se edita ni se borra | crear una consulta deja su entrada | un cambio sin entrada |
| R15 | Las fotos se tapan antes de guardarse o mandarse a la IA; un PDF sigue solo si la médica confirma que no tiene datos identificables | la IA recibe la foto con el nombre tapado | se guarda la foto original |

Los tests existentes cubren estas reglas pero todavía no las nombran (ver ESTADO.md).

## Quién puede hacer qué

| Rol | Puede | No puede |
|---|---|---|
| Médica habilitada | todo sobre sus pacientes, plantillas, guías, citas y su registro | ver datos de otra médica, editar una consulta cerrada, borrar pacientes o el registro |
| Cuenta de Google no habilitada | iniciar sesión y ver "Sin acceso" | leer o escribir cualquier dato |
| Institución u otro médico | Por definir (cada paciente ya guarda su dueño) | |

## Dudas abiertas

Las decisiones provisorias que tiene que confirmar la médica están en docs/plan/ESTADO.md, "Decisiones a confirmar".

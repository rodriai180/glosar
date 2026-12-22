# Producto

## Problema

- **Quién:** una médica que hace consultas de geriatría (valoración geriátrica integral, VGI), medicina interna y emergencia. En el MVP es la única usuaria
- **Qué le cuesta hoy:** escribir la historia y el informe de cada consulta. Cuánto tiempo le lleva: Por definir
- **Cómo lo resuelve hoy:** con ChatGPT (tiene su historial de pacientes ahí; por eso la app importa ese markdown). Lo demás: Por definir
- **Evidencia:** reunión con la médica del 20/12/2026 (audios y su plantilla VGI, docs/ejemplos/VGI_Anamnesis.md). Objetivo inmediato: presentar el prototipo (ANII, sanatorios)

## Hipótesis

Por definir. Formato: Creemos que la médica va a {{conducta}} porque {{motivo}}. Lo sabremos si {{medida y número}} antes de {{fecha}}. Si no pasa, {{cambiar | parar}}.

## Tareas clave

| # | Tarea | Frecuencia | Hoy tarda | Meta |
|---|---|---|---|---|
| T1 | Documentar una consulta hablando y obtener el informe revisado | cada consulta | Por definir | Por definir |
| T2 | Consultar la historia de un paciente: informes, medicación, resultados, resumen o una pregunta (propuesta, a confirmar) | Por definir | Por definir | encontrar un informe en 2 toques o menos; ver qué tomaba en una fecha en 2 toques |
| T3 | Organizar el día: agendar y ver a quién atiende hoy (propuesta, a confirmar) | Por definir | Por definir | Por definir |

## Alcance

**MVP (construido, partes 1 a 30):**
- Inicio de sesión con Google; solo médicas habilitadas
- Pacientes como proyectos: chat general (resumen y preguntas sobre su historia) y lista de consultas. Buscador por nombre o documento
- Consulta con fecha, tipo, tipo de historia y motivo. Notas escritas, notas de voz transcritas y modo en vivo (graba la consulta en tramos)
- Cierre con botón o por voz: informe por secciones con la plantilla del tipo de historia, revisado por la médica. Una consulta cerrada solo admite notas posteriores
- Plantillas: las de cada tipo de historia (VGI y provisorias) y las propias, con escalas que calcula la app
- Ficha, Evolución (medicación y paraclínica en el tiempo, con gráficos) y adjuntos (fotos tapadas y PDF)
- Faltantes de la plantilla y pendientes para la próxima consulta
- Guías clínicas cargadas por la médica: respuestas y sugerencias solo con cita
- Asistente general por órdenes ("agendame a María el martes a las 10")
- Agenda sincronizada hacia Google Calendar; desde una cita se abre la consulta
- Importar desde markdown (ChatGPT) y exportar a PDF y a HL7 FHIR R4
- Registro de accesos e indicador de uso de IA ("IA hoy: 23 de 500")
- Datos que identifican al paciente cifrados en el celular; a la IA solo va texto seudonimizado

**Después (sin planificar todavía):** apps de Android e iOS con Capacitor; publicación y prueba con la médica en su celular; varios médicos por institución (cada paciente ya guarda su dueño).

**No va:**
- Diagnóstico o interpretación de imágenes por la IA: transcribe, ordena, resume y extrae; la médica interpreta y firma
- Guardar audios: se transcriben y se descartan
- Login en dos pasos, respaldo y borrado de pacientes
- Formatos de exportación por país (como la HCEN de Uruguay) y módulos por especialidad
- Cloud Functions y servicios pagos sin aprobación previa

## Restricciones

- Costo: Firebase plan Spark (gratis) y cuota gratuita de Gemini. Sin Cloud Functions ni Storage
- Datos sensibles y normas: datos de salud. Lo identificable va cifrado y la IA recibe texto seudonimizado; los atajos que quedan están en DEUDA_TECNICA.md. Normativa del país y acuerdos de tratamiento de datos: Por definir
- Dispositivo real del usuario: celular, Android con Chrome o iPhone con la PWA instalada desde Safari. Modelo: Por definir

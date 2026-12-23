# Deuda técnica

Decisiones aceptadas solo para el prototipo. Hay que resolverlas antes de usar la app con pacientes reales a escala. Se revisa al cerrar cada fase.

## Cuota gratuita de Gemini

La IA usa la cuota gratuita de la Gemini Developer API a través de Firebase AI Logic. Tiene límites diarios y por minuto bajos, y no ofrece garantías de disponibilidad.

Pendiente: pasar a un plan pago (Gemini Developer API con facturación o Vertex AI en Firebase) y revisar el límite diario de la app (parte 9).

## Datos enviados a Gemini (seudonimizados, no anónimos)

Desde la parte 23, antes de cada llamada se reemplazan por marcadores el nombre, las palabras del nombre, el documento, el teléfono, el email y la dirección del paciente, y en lugar de la fecha de nacimiento va la edad. Quedan fuera:
- El audio de las notas de voz: va tal cual, con la voz de la médica y los nombres que diga. Se le pide a la IA que escriba [NOMBRE] en lugar de cualquier nombre de persona, y lo que transcribe se seudonimiza al guardar.
- Modo en vivo (parte 28): cada tramo de audio lleva la voz del paciente, de acompañantes y todo lo que se diga en la consulta, sin seudonimizar (solo el texto transcripto se seudonimiza al guardar). El audio no se guarda.
- Fotos y PDF de estudios (parte 27): la foto va con las zonas que tapó la médica; lo que no tape (un nombre en un rincón, un código de barras) llega a la IA. El PDF va entero, después de que la médica confirma que no tiene datos identificables.
- Datos que la app no conoce: nombres de familiares, lugares de trabajo, otros números. Se mandan como estén escritos.
- Documentos o teléfonos de menos de 6 dígitos no se reemplazan (reemplazarlos rompería dosis y valores).
- Un nombre que también es palabra común ("Dolores", "Rosa") se reemplaza en todo el texto, también donde no es el nombre: a la IA le llega el marcador en lugar de la palabra. Al guardar no se pierde (en pantalla vuelve la palabra, con la mayúscula del nombre), pero la IA no la ve.

En la cuota gratuita, Google puede usar el contenido para mejorar sus productos.

Pendiente: usar un plan pago, donde el contenido no se usa para entrenar, firmar los acuerdos de tratamiento de datos que exija la normativa del país, y evaluar un anonimizador de texto libre y la transcripción local del audio.

## Registro de accesos escrito desde el cliente

La app escribe el registro de accesos desde el navegador. Cada cambio va en el mismo lote que su entrada y las reglas no dejan editar ni borrar entradas, pero quien tenga una sesión válida y use el SDK de Firebase directamente puede leer o escribir datos sin dejar entrada (por ejemplo, abrir un paciente no escribe nada por sí solo).

Pendiente: registrar desde el servidor con Cloud Functions (disparadores de Firestore para los cambios y una función para las lecturas), que requieren el plan Blaze.

## Texto clínico sin cifrar en Firestore

Desde la parte 22 se cifra en el celular solo lo que identifica al paciente (nombre, documento, contacto) y los adjuntos. El texto clínico (mensajes, motivos, informes, medicación, paraclínica) queda sin cifrar en Firestore, para poder mandarlo a la IA. Se guarda seudonimizado desde la parte 23, pero quien acceda a la base ve historias clínicas sin nombre.

Pendiente: cifrar también el texto clínico y descifrarlo solo para mandarlo a la IA desde un servidor de confianza (Cloud Functions, plan Blaze), o con un proveedor de IA que acepte datos cifrados de extremo a extremo.

## Clave de datos solo de la médica

Si la médica pierde la frase y el código de recuperación, los datos cifrados no se recuperan: nadie más tiene la clave. Tampoco hay forma de que otro médico o la institución accedan a los pacientes.

Pendiente: definir con la institución un esquema de custodia (por ejemplo, un segundo envoltorio de la clave con una clave de la institución guardada fuera de línea) antes de usarla con pacientes reales.

## Frase provisoria para probar la app

Desde el 22/12/2026, a pedido del usuario, la app no pide la frase secreta mientras la médica no la crea en Configuración. La clave de datos se envuelve con una frase fija que está en el código (`FRASE_PROVISORIA`, con una sola iteración de PBKDF2), así que hasta entonces quien acceda a la base puede descifrar los datos identificables. Mientras tanto no hay bloqueo a los 30 minutos sin uso. Al crear la frase, la misma clave se envuelve de nuevo: lo cargado no se migra y queda protegido.

Pendiente: antes de cargar pacientes reales, crear la frase y decidir si se vuelve a exigirla al entrar (sacar `abrirSinFrase` del guard `conClave`).

## Registro de accesos de prueba borrado

El 21/12/2026 se borraron de producción las colecciones pacientes, citas y registro con la CLI de Firebase (firebase firestore:delete), que usa credenciales de administrador y saltea las reglas. Eran datos de prueba de antes del cifrado (parte 22). Las reglas siguen sin permitir borrar el registro desde la app, pero quien tenga acceso de administrador al proyecto puede hacerlo sin dejar rastro.

Pendiente: antes de usar la app con pacientes reales, restringir quién tiene acceso de administrador al proyecto y llevar el registro a un almacenamiento que no se pueda borrar (por ejemplo, exportación periódica a un bucket con retención bloqueada, que requiere el plan Blaze).


## Búsqueda en guías por palabras clave

Las guías clínicas (parte 29) se buscan en el cliente contando palabras clave de la pregunta en cada fragmento: no encuentra sinónimos ni preguntas formuladas con otras palabras ("tensión" no encuentra "presión"), y descarga todos los fragmentos de cada guía una vez por sesión (después quedan en memoria). Una guía de más de 450 fragmentos (unos 900 kB de texto) se carga en partes, por el límite de escrituras de un lote. Las guías se cargan solo como texto o markdown.

Pendiente: con el plan Blaze, generar embeddings de cada fragmento al cargarlo y buscar por similitud con la búsqueda vectorial de Firestore (desde una Cloud Function). Cargar guías en PDF necesita una librería para extraer el texto (pdfjs-dist), que es una dependencia nueva.

## Exportación FHIR sin terminologías codificadas

El Bundle FHIR R4 (parte 30) lleva los fármacos, los estudios, el motivo y el tipo de consulta como texto (`CodeableConcept.text`), sin códigos SNOMED CT, LOINC ni ATC; el documento del paciente va sin `system`, y el autor de los informes es un texto ("Médica tratante"), no un Practitioner. Es válido en FHIR R4 base, pero otro sistema no puede interpretar los datos automáticamente.

Pendiente: definir con la institución el perfil de destino (por ejemplo, el de la HCEN de Uruguay), codificar con sus terminologías y agregar la médica como Practitioner.

## Eventos de un historial importado en varios lotes

Los eventos confirmados de un historial importado (parte 30) se guardan en lotes de consultas enteras de hasta 450 escrituras. Si un lote falla después de que otros se guardaron, los anteriores quedan y volver a guardar los duplicaría (se corrigen con una anulación en la pestaña Evolución).

Pendiente: con una Cloud Function (plan Blaze), guardar todo en el servidor de una vez, o marcar en cada consulta importada si sus eventos ya se guardaron.

## Guardar sin conexión depende de no cerrar la app

Firestore no usa su copia local en disco: lo que se guarda sin señal queda en memoria y sale cuando vuelve, pero se pierde si se cierra o recarga la app. La franja "Sin conexión. Dejá la app abierta." lo avisa. Los audios sin transcribir tampoco sobreviven a una recarga (R8).

Pendiente: evaluar la persistencia local de Firestore (`persistentLocalCache`). Dejaría el texto clínico guardado en el celular, así que primero hay que decidir cómo protegerlo.

## Tamaño de la descarga inicial

El build de producción baja unos 1.000 kB al abrir (258 kB comprimidos), casi todo Firebase y Angular, apenas por encima del aviso de 1 MB de angular.json. El aviso no frena el build.

Pendiente: al publicar (fase 4), medir cuánto tarda en abrir en el celular de la médica con datos móviles y, si molesta, cargar App Check y la IA después de la primera pantalla.

## Hallazgos abiertos de la revisión de código (21/12/2026)

Siguen en el código al 22/12/2026. Lo resuelto de esa revisión y de la de SOLID queda en git (docs/code_review.md y docs/code_review_solid.md, borrados al adoptar el método).

| Atajo | Riesgo | Se resuelve cuando |
|---|---|---|
| ia/ia.service.ts (`llamar`): lee el contador de uso y lo incrementa en dos pasos, sin transacción | cerca del límite, dos llamadas simultáneas (dos pestañas, voz y asistente) pasan las dos y se excede la cuota diaria | se hace en un `runTransaction`, o se acepta el margen con una sola médica |
| calendario/citas.service.ts (`crear`, `mover`): primero Google Calendar, después Firestore | si falla Firestore, el evento queda huérfano en Google y reintentar crea otro | se borra el evento si falla Firestore, o se registra su id para conciliar |
| importar-exportar/importar.service.ts: crea el paciente y después las consultas de a una | si falla a la mitad, reintentar crea un segundo paciente con el resto del historial | id idempotente, deshacer lo creado, o no ofrecer reintento |
| ia/ia.service.ts (`conversar`): `respuesta.candidates![0]` fuera del manejo de errores | una respuesta sin candidatos (filtrada) muestra un error técnico | se valida `candidates` y se lanza `ErrorIa(MENSAJE_ERROR)` |
| importar-exportar/pdf.ts: `codigo()` no normaliza el texto a NFC | una letra acentuada en forma NFD sale como "n?" en el PDF | se normaliza a NFC al entrar a `generarPdf()` |
| importar-exportar/exportar-pdf.ts (`registrar`): la exportación se anota al tocar Descargar o Compartir, sin esperar la escritura | guardar el enlace con una pulsación larga no deja entrada, y si falla la escritura el PDF sale igual (el error queda en la consola) | se arma el PDF en un `blob:` que solo se entrega desde el toque, o se acepta con una sola médica |
| importar-exportar/exportar-pdf.ts (`compartir`): el `catch` no llama a `console.error` | un fallo real al compartir no deja rastro para diagnosticarlo | se agrega `console.error` salvo en `AbortError` |

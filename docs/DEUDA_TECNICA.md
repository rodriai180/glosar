# Deuda técnica

Decisiones aceptadas solo para el prototipo. Hay que resolverlas antes de usar la app con pacientes reales a escala.

## Cuota gratuita de Gemini

La IA usa la cuota gratuita de la Gemini Developer API a través de Firebase AI Logic. Tiene límites diarios y por minuto bajos, y no ofrece garantías de disponibilidad.

Pendiente: pasar a un plan pago (Gemini Developer API con facturación o Vertex AI en Firebase) y revisar el límite diario de la app (parte 9).

## Datos enviados sin anonimizar

Los textos y audios de las consultas se envían a Gemini tal cual, con nombres y datos clínicos. En la cuota gratuita, Google puede usar el contenido para mejorar sus productos.

Pendiente: usar un plan pago, donde el contenido no se usa para entrenar, firmar los acuerdos de tratamiento de datos que exija la normativa del país, y evaluar anonimizar los datos antes de enviarlos.

## Registro de accesos escrito desde el cliente

La app escribe el registro de accesos desde el navegador. Cada cambio va en el mismo lote que su entrada y las reglas no dejan editar ni borrar entradas, pero quien tenga una sesión válida y use el SDK de Firebase directamente puede leer o escribir datos sin dejar entrada (por ejemplo, abrir un paciente no escribe nada por sí solo).

Pendiente: registrar desde el servidor con Cloud Functions (disparadores de Firestore para los cambios y una función para las lecturas), que requieren el plan Blaze.

## Texto clínico sin cifrar en Firestore

Desde la parte 22 se cifra en el celular solo lo que identifica al paciente (nombre, documento, contacto) y los adjuntos. El texto clínico (mensajes, motivos, informes, medicación, paraclínica) queda sin cifrar en Firestore, para poder mandarlo a la IA. Se guarda seudonimizado desde la parte 23, pero quien acceda a la base ve historias clínicas sin nombre.

Pendiente: cifrar también el texto clínico y descifrarlo solo para mandarlo a la IA desde un servidor de confianza (Cloud Functions, plan Blaze), o con un proveedor de IA que acepte datos cifrados de extremo a extremo.

## Clave de datos solo de la médica

Si la médica pierde la frase y el código de recuperación, los datos cifrados no se recuperan: nadie más tiene la clave. Tampoco hay forma de que otro médico o la institución accedan a los pacientes.

Pendiente: definir con la institución un esquema de custodia (por ejemplo, un segundo envoltorio de la clave con una clave de la institución guardada fuera de línea) antes de usarla con pacientes reales.

## Registro de accesos de prueba borrado

El 21/12/2026 se borraron de producción las colecciones pacientes, citas y registro con la CLI de Firebase (firebase firestore:delete), que usa credenciales de administrador y saltea las reglas. Eran datos de prueba de antes del cifrado (parte 22). Las reglas siguen sin permitir borrar el registro desde la app, pero quien tenga acceso de administrador al proyecto puede hacerlo sin dejar rastro.

Pendiente: antes de usar la app con pacientes reales, restringir quién tiene acceso de administrador al proyecto y llevar el registro a un almacenamiento que no se pueda borrar (por ejemplo, exportación periódica a un bucket con retención bloqueada, que requiere el plan Blaze).


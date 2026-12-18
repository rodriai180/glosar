# Deuda técnica

Decisiones aceptadas solo para el prototipo. Hay que resolverlas antes de usar la app con pacientes reales a escala.

## Cuota gratuita de Gemini

La IA usa la cuota gratuita de la Gemini Developer API a través de Firebase AI Logic. Tiene límites diarios y por minuto bajos, y no ofrece garantías de disponibilidad.

Pendiente: pasar a un plan pago (Gemini Developer API con facturación o Vertex AI en Firebase) y revisar el límite diario de la app (parte 9).

## Datos enviados sin anonimizar

Los textos y audios de las consultas se envían a Gemini tal cual, con nombres y datos clínicos. En la cuota gratuita, Google puede usar el contenido para mejorar sus productos.

Pendiente: usar un plan pago, donde el contenido no se usa para entrenar, firmar los acuerdos de tratamiento de datos que exija la normativa del país, y evaluar anonimizar los datos antes de enviarlos.

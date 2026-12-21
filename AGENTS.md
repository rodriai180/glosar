<!-- AGENTS.md -->

# Asistente médico con IA - MVP

## Business Requirements

Este proyecto construye una app mobile first para que una médica documente sus consultas hablando, y la IA genere los informes. Funcionalidades clave:

- La médica inicia sesión
- Pacientes y consultas: cada paciente funciona como un proyecto, con un chat general (preguntas sobre todo su historial) y una lista de consultas. "Nueva consulta" abre un chat con fecha, tipo y motivo
- Buscador de pacientes por nombre o documento
- Voz a texto: la médica manda notas de voz en el chat de la consulta y quedan transcritas
- Informes automáticos: al cerrar una consulta (con un botón o diciendo por voz "terminó la consulta, guardala y generá el informe") se genera el informe con una plantilla; la médica lo revisa y la consulta queda archivada. Una consulta cerrada no se edita: solo admite notas posteriores
- Plantillas: una plantilla por defecto, y la médica puede crear las suyas
- Ficha del paciente: pantalla con todo lo generado (informes, historia, documentos)
- Resumen en el chat: la médica pide "resumime este paciente" y recibe un resumen en texto plano
- Preguntas a la IA sobre el paciente, respondidas a partir de su historia guardada
- Asistente general: un chat aparte, fuera de los pacientes, para dar órdenes a la app ("agendame a María el martes a las 10", "abrí una consulta nueva para Juan", "¿a quién veo hoy?")
- Calendario sincronizado con Google Calendar; desde una cita se abre la consulta del paciente
- Importar un paciente desde un archivo markdown exportado de ChatGPT, con sus consultas separadas por fecha
- Exportar a PDF todo lo de un paciente
- Registro de accesos: quién vio o cambió qué y cuándo
- Indicador de uso de IA ("IA hoy: 23 de 500"), con aviso al acercarse al límite y un mensaje claro cuando se agota

## Limitations

Para el MVP hay un solo usuario (la médica), pero cada paciente guarda su dueño para soportar varios médicos en el futuro.

Para el MVP la voz se captura solo con notas de voz dictadas por la médica. No se graba la consulta en vivo.

Para el MVP los audios no se guardan: se transcriben y se conserva solo el texto.

Para el MVP no hay login en dos pasos, ni respaldo ni borrado de pacientes.

Para el MVP no se suben fotos ni documentos para pasarlos a texto, y no hay línea de tiempo del paciente.

La IA nunca diagnostica ni interpreta imágenes: transcribe, ordena y resume. La médica interpreta y firma.

Para el MVP no hay formatos de exportación por país (como la HCEN de Uruguay) ni módulos por especialidad.

Para el MVP la IA usa la cuota gratuita de Gemini y los datos se envían sin anonimizar. Esto es solo para el prototipo y queda registrado como deuda técnica en docs/.

## Technical Decisions

- Angular, última versión estable, con standalone components y signals
- PWA con @angular/pwa (en el MVP, iOS se usa como PWA instalada desde Safari)
- Capacitor para generar las apps de Android e iOS
- npm como gestor de paquetes
- Firebase en plan Spark (gratis): Auth, Firestore, Storage y Hosting
- Cloud Functions solo si hace falta y con aprobación previa del usuario, porque requieren el plan Blaze
- IA: SDK de cliente de Firebase AI Logic con la Gemini Developer API, modelo Gemini Flash-Lite (la versión estable vigente), protegido con App Check. Nunca poner API keys en el código del cliente
- Los audios se envían directo a Gemini dentro de la llamada; no se suben a Storage
- El uso de IA se cuenta en Firestore por día, con reinicio a la medianoche hora del Pacífico (el mismo reinicio que la cuota de Gemini)
- Google Calendar API para el calendario. A Google solo se envían las iniciales del paciente y la hora ("Consulta M. L."), nunca datos clínicos
- Firebase Emulator Suite para desarrollo y tests. Los tests nunca usan el proyecto de producción, y las llamadas a la IA se simulan
- Interfaz en español
- Scripts para iniciar los emuladores y cargar datos de prueba en scripts/

## Starting Point

La app Angular ya está creada (routing, SCSS) y tiene instalados firebase, @angular/fire y Capacitor (inicializado con webDir dist/glosar/browser). Falta agregar la PWA y conectar Firebase.

## Color Scheme

- Accent: `#TBD` - líneas de acento, resaltados
- Primary: `#TBD` - links, secciones clave
- Secondary: `#TBD` - botones de envío, acciones importantes
- Headings: `#TBD` - títulos principales
- Gray Text: `#TBD` - texto de apoyo, etiquetas

## Coding standards

1. Usar las últimas versiones de las librerías y los enfoques idiomáticos vigentes
2. Mantenerlo simple: NUNCA sobrediseñar, SIEMPRE simplificar, SIN programación defensiva innecesaria. Sin funcionalidades extra: foco en la simplicidad.
3. Ser conciso. README mínimo. IMPORTANTE: nunca usar emojis
4. Ante un problema, identificar siempre la causa raíz antes de intentar un arreglo. No adivinar. Probar con evidencia y después arreglar la causa raíz.

## Working documentation

Todos los documentos para planificar y ejecutar este proyecto están en el directorio docs/.
Revisar el documento docs/PLAN.md antes de empezar.

## Decisiones autónomas

Trabajá las partes del PLAN en orden y sin frenar entre una y otra, salvo en los casos de "Consultar al usuario".

### Flujo por parte

1. Implementar la parte con sus tests.
2. Correr `ng test`, `npm run test:emu` y `ng build`.
3. Llamar al subagente `revisor` con el número de parte.
4. Si devuelve CORREGIR, corregir y volver al paso 2 (como máximo 3 vueltas; después, consultar al usuario).
5. Si devuelve APROBADO, marcar las casillas, hacer commit en la rama `mvp` y seguir con la próxima parte.
6. Si devuelve CONSULTAR AL USUARIO, frenar y preguntar.

### Decidir solo

- Detalles de implementación, nombres, estructura de archivos y tests.
- Elegir la opción más simple cuando hay varias equivalentes.
- Textos de la interfaz y ajustes de UX que no cambian el alcance.
- Valores provisorios que el PLAN ya propone (anotarlos en "Decisiones a confirmar").
- Pasos que necesitan el celular o datos de la médica: dejarlos como pendientes en el PLAN y seguir.

### Consultar al usuario (siempre frenar)

- Cualquier escritura, borrado o publicación en producción (Firestore, reglas, índices, Hosting).
- Cambios al modelo de datos aprobado (docs/MODELO_DATOS.md).
- Dependencias nuevas, Cloud Functions, plan Blaze o servicios pagos.
- Algo que contradiga el PLAN, lo que pidió la médica o las reglas de privacidad.
- Borrar datos del usuario o hacer push forzado.

Al terminar cada parte, dejar en el commit un resumen corto: qué se hizo, qué quedó pendiente y por qué.

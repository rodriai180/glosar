<!-- docs/PLAN.md -->

# Pasos de alto nivel del proyecto

## Cómo usar este plan

- El agente marca cada subpaso con `[x]` apenas lo termina, en el mismo cambio que lo implementa.
- Una parte se da por cerrada solo cuando pasan sus tests y se cumplen sus criterios de éxito.
- No se empieza una parte sin cerrar la anterior. Las partes 1 y 5 requieren aprobación explícita del usuario.
- Cloud Functions, nuevas dependencias pesadas o cambios de alcance: consultar antes.
- Tests unitarios con Vitest (`ng test`), junto al código (`*.spec.ts`). Los que tocan Firebase corren contra la Emulator Suite con el projectId `demo-glosar`, que no puede llegar a producción. La IA y Google Calendar siempre se simulan en los tests.
- Los scripts son Node (`.mjs`) para que funcionen igual en Windows, macOS y Linux.

## Decisiones a confirmar

Se resuelven en la parte indicada, preguntando al usuario:

- Método de login (parte 4). Decidido: Google.
- Paleta de colores (parte 2). Hasta definirla, colores provisorios en variables SCSS.
- Límite diario de IA (parte 9). Valor configurable; se fija según la cuota vigente de Gemini Flash-Lite.
- Sincronización del calendario (parte 19). Propuesta: una dirección, de la app hacia Google.
- Librería de PDF (parte 17). Propuesta: pdfmake.

---

## Parte 1: Plan

Enriquecer este documento con subpasos en checklist para que el agente los vaya marcando, y con tests y criterios de éxito para cada parte. Crear un AGENTS.md en cada subcarpeta. Asegurarse de que el usuario revise y apruebe el plan.

- [x] Leer AGENTS.md y el estado actual del repositorio
- [x] Agregar subpasos, tests y criterios de éxito a cada parte
- [x] Crear docs/AGENTS.md, scripts/AGENTS.md y src/app/AGENTS.md
- [x] Aprobación del usuario

Tests: no aplica (sin código).

Criterios de éxito:
- Cada parte tiene checklist, tests y criterios verificables
- El usuario aprueba el plan

## Parte 2: Scaffolding

Revisar lo ya creado y completar: agregar la PWA con @angular/pwa, verificar que el build sale en dist/glosar/browser y que una pantalla "hola mundo" funciona localmente e instalable.

- [x] Revisar package.json: alinear versiones de @capacitor/core y @capacitor/cli (hoy 9.x y 8.x) y mover @capacitor/cli a devDependencies
- [x] `ng add @angular/pwa` (manifest, service worker, íconos)
- [x] Manifest en español: nombre, nombre corto, colores provisorios, `display: standalone`
- [x] Reemplazar la pantalla inicial por un "hola mundo" en español
- [x] Variables de la paleta (provisorias) en src/styles.scss y estilos base mobile first
- [x] Ajustar app.spec.ts al nuevo contenido
- [x] README mínimo en español (requisitos, levantar, testear)
- [x] Actualizar Node a 24 o superior en la máquina de desarrollo (instalado Node 26 LTS, npm 11 y Java 25)
- [ ] Íconos propios de la app (hoy son los de Angular)

Tests:
- `ng test` pasa
- `ng build` termina sin errores y genera dist/glosar/browser con index.html, manifest.webmanifest y ngsw-worker.js

Criterios de éxito:
- El build de producción servido localmente se puede instalar como app desde Chrome
- Chrome no reporta errores de instalabilidad ni de manifest (`Page.getInstallabilityErrors`; Lighthouse ya no audita PWA)

## Parte 3: Firebase y emuladores

Configurar el proyecto de Firebase y la Emulator Suite (Auth, Firestore, Storage, Hosting), con los scripts de inicio y de datos de prueba en scripts/. Probar una lectura y una escritura contra el emulador de Firestore.

- [x] Instalar firebase-tools, firebase-admin y @firebase/rules-unit-testing como devDependencies
- [x] Verificar Java instalado (lo requiere el emulador de Firestore)
- [x] firebase.json, .firebaserc, firestore.rules, firestore.indexes.json, storage.rules; Hosting apuntando a dist/glosar/browser con rewrite a index.html
- [x] Reglas iniciales cerradas (todo denegado) hasta la parte 5
- [x] Proveer Firebase (Auth y Firestore) en app.config.ts con @angular/fire usando environment.firebase
- [x] Conectar a los emuladores cuando `environment.useEmulators` es true
- [x] scripts/emulators.mjs: inicia los emuladores con import/export de datos locales
- [x] scripts/seed.mjs: borra los emuladores y carga datos de prueba (por ahora, el usuario de prueba); apunta siempre a los emuladores
- [x] Tests de integración en `*.emu.spec.ts`, separados de `ng test` por la configuración `emuladores` de angular.json
- [x] Scripts npm: `emulators`, `seed`, `test:emu` (este último con `firebase emulators:exec --project demo-glosar`)
- [x] Ignorar en git la carpeta de datos exportados del emulador y los logs

Tests:
- Test de integración: escribe un documento en Firestore y lo lee de vuelta, contra el emulador
- `npm run test:emu` pasa

Criterios de éxito:
- `npm run emulators` y `npm run seed` funcionan en una máquina limpia siguiendo el README
- Ningún test ni script usa el proyecto de producción

## Parte 4: Autenticación

Agregar el inicio y cierre de sesión con Firebase Auth. Sin sesión iniciada solo se ve el login. Tests completos contra el emulador.

- [x] Confirmar el método de login con el usuario (Google)
- [x] Habilitar el proveedor en Firebase Auth (consola, hecho por el usuario; el emulador lo soporta sin configuración)
- [x] Servicio de sesión con el usuario actual como signal
- [x] Pantalla de login en español
- [x] Guard de rutas: sin sesión redirige a /login; con sesión, /login redirige al inicio
- [x] Botón de cerrar sesión
- [x] Cuenta de Google de prueba en el seed
- [x] Prueba manual: login con Google real en el navegador

Tests:
- Login con una cuenta de Google simulada contra el emulador de Auth; un login fallido muestra un mensaje y cerrar la ventana de Google no
- El guard bloquea rutas sin sesión y las permite con sesión
- Cerrar sesión vuelve al login

Criterios de éxito:
- Sin sesión no se puede ver ninguna pantalla salvo el login
- La sesión persiste al recargar la página

## Parte 5: Modelo de datos y reglas de seguridad

Proponer el esquema de Firestore (pacientes, consultas, mensajes, informes, plantillas, citas, registro de accesos, uso de IA), con dueño por paciente, y las reglas de seguridad. Documentarlo en docs/ y obtener la aprobación del usuario antes de seguir.

- [x] docs/MODELO_DATOS.md: colecciones, campos, tipos, índices y reglas
- [x] Lista de médicos habilitados (`medicos/{email}`, cargada a mano): las reglas solo dan acceso a esos usuarios, porque cualquier cuenta de Google puede iniciar sesión
- [x] Habilitar en producción las cuentas de Google que indique el usuario (por ahora, la del usuario; reglas e índices ya publicados)
- [x] Pantalla "Sin acceso" para usuarios que inician sesión y no están habilitados
- [x] Campo `ownerId` en cada paciente; las subcolecciones heredan el acceso del paciente
- [x] Consulta con estado abierta/cerrada; una cerrada no admite cambios, solo notas posteriores
- [x] Registro de accesos solo de alta (sin editar ni borrar)
- [x] Documento de uso de IA por dueño y día (fecha en hora del Pacífico)
- [x] Escribir firestore.rules según el modelo
- [x] Tipos TypeScript del modelo en src/app
- [x] Aprobación del usuario

Tests (con @firebase/rules-unit-testing contra el emulador):
- Un usuario no puede leer ni escribir pacientes de otro dueño
- Sin sesión, o con sesión de un usuario no habilitado, no se puede leer ni escribir nada
- No se pueden modificar mensajes de una consulta cerrada, pero sí agregar notas posteriores
- No se puede editar ni borrar el registro de accesos

Criterios de éxito:
- Modelo documentado y aprobado por el usuario
- Todos los tests de reglas pasan

## Parte 6: Pacientes y consultas

Crear pacientes, cada uno con su chat general y su lista de consultas. "Nueva consulta" abre un chat de texto con fecha, tipo y motivo, y la consulta se puede cerrar. Tests completos contra el emulador.

- [x] Lista de pacientes del dueño (pantalla de inicio)
- [x] Alta de paciente: nombre, documento y datos básicos
- [x] Pantalla del paciente con su chat general y su lista de consultas
- [x] "Nueva consulta": formulario con fecha, tipo y motivo
- [x] Chat de la consulta con mensajes de texto en tiempo real
- [x] Botón para cerrar la consulta (el informe se agrega en la parte 12)
- [x] Consulta cerrada: el chat queda de solo lectura y permite agregar notas posteriores
- [x] Datos de prueba de pacientes y consultas en el seed
- [x] Presupuesto del bundle inicial: aviso 1 MB, error 1.5 MB (el SDK de Firebase ocupa ~700 kB; Firestore incluye re2js y no se puede quitar)

Tests:
- Crear paciente y verlo en la lista
- Crear consulta, enviar mensajes y verlos en orden
- Cerrar consulta: no acepta mensajes nuevos y sí notas posteriores

Criterios de éxito:
- El flujo completo funciona en un celular (vista mobile) contra los emuladores
- Los cambios se ven sin recargar

## Parte 7: Buscador de pacientes

Buscar pacientes por nombre o documento. Tests de búsqueda con datos de prueba.

- [x] Campo de búsqueda en la lista de pacientes
- [x] Filtro sobre la lista ya cargada del dueño, sin distinguir mayúsculas ni tildes
- [x] Búsqueda por documento ignorando puntos y guiones
- [x] Mensaje "Sin resultados"

Tests:
- "jose" encuentra a "José"; "maria lopez" encuentra a "María López"
- Un documento con y sin puntos encuentra al mismo paciente
- Una búsqueda sin coincidencias muestra "Sin resultados"

Criterios de éxito:
- Los resultados aparecen mientras se escribe, sin demora perceptible con los datos de prueba

## Parte 8: Conexión con la IA

Conectar Firebase AI Logic con Gemini Flash-Lite y App Check. Probar la conectividad con una pregunta simple ("2+2") y confirmar que la llamada funciona.

- [x] Habilitar Firebase AI Logic con la Gemini Developer API en la consola
- [x] Configurar App Check con Fraud Defense (reCAPTCHA Enterprise; reCAPTCHA v3 está obsoleto) para la web y token de debug para desarrollo
- [x] Activar el enforcement de App Check para AI Logic
- [x] Servicio único de IA: todas las llamadas pasan por él (permite contar uso y simularlo en tests)
- [x] Modelo Gemini Flash-Lite estable vigente, definido en un solo lugar (gemini-3.5-flash-lite)
- [x] Instrucción de sistema base: la IA transcribe, ordena y resume; nunca diagnostica ni interpreta imágenes
- [x] Pantalla o botón temporal de prueba "2+2" (ruta /prueba-ia)
- [x] docs/DEUDA_TECNICA.md: cuota gratuita de Gemini y datos enviados sin anonimizar

Tests:
- Unitario del servicio de IA con el modelo simulado
- Manual: la pregunta "2+2" devuelve "4" desde el navegador

Criterios de éxito:
- La llamada real funciona y no hay ninguna API key de Gemini en el código del cliente
- Sin token de App Check válido la llamada es rechazada

## Parte 9: Uso de IA

Contar las llamadas a la IA por día en Firestore, mostrar el indicador en la app y manejar el límite agotado con un mensaje claro. Tests con la IA simulada.

- [x] Confirmar el límite diario con el usuario (500 provisorio; RPM real 15, RPD a confirmar en AI Studio)
- [x] Incrementar el contador del día en cada llamada (fecha en hora del Pacífico)
- [x] Indicador "IA hoy: N de M" visible en la app
- [x] Aviso al acercarse al límite (por ejemplo, al 80%)
- [x] Al agotarse: no se llama a la IA y se muestra un mensaje claro
- [x] Tratar el error de cuota de Gemini con el mismo mensaje (el de cuota por minuto pide esperar un minuto)

Tests:
- Cada llamada simulada incrementa el contador
- El cambio de día se calcula en hora del Pacífico (casos justo antes y después de medianoche)
- Con el límite alcanzado no se llama a la IA y aparece el mensaje
- El aviso aparece al cruzar el umbral

Criterios de éxito:
- El indicador coincide con las llamadas hechas en el día
- La médica nunca ve un error técnico al agotarse la cuota

## Parte 10: Voz a texto

Grabar notas de voz en el chat de la consulta y enviarlas a Gemini para transcribirlas; guardar solo el texto. Tests con la IA simulada y una prueba manual en el celular.

- [x] Botón de grabar en el chat de la consulta (MediaRecorder)
- [ ] Verificar el formato de audio que graba cada navegador (Chrome, Safari iOS) y que Gemini lo acepte (Chrome: audio/webm, verificado; Safari iOS: audio/mp4, falta probar en el celular)
- [x] Enviar el audio en línea a Gemini con instrucción de transcribir literal
- [x] Guardar solo el texto como mensaje; el audio se descarta (no va a Storage)
- [x] Estados visibles: grabando, transcribiendo, error
- [x] Manejo del permiso de micrófono denegado

Tests:
- Con la IA simulada, una nota de voz termina como mensaje de texto
- No se sube nada a Storage
- Permiso denegado muestra un mensaje claro

Criterios de éxito:
- Prueba manual en el celular (Android Chrome y Safari iOS como PWA): una nota dictada queda transcrita correctamente

## Parte 11: Plantillas

Incluir una plantilla de informe por defecto y permitir que la médica cree las suyas. Tests completos.

- [x] Plantilla por defecto incluida en la app (no editable)
- [x] Pantalla de plantillas: listar, crear, editar y borrar las propias
- [x] Una plantilla es un nombre y un texto con las secciones del informe
- [x] Elegir la plantilla predeterminada para nuevos informes

Tests:
- La plantilla por defecto siempre está disponible
- Crear, editar y borrar una plantilla propia contra el emulador
- Otro dueño no ve las plantillas ajenas (regla)

Criterios de éxito:
- La médica puede crear una plantilla desde el celular y usarla en la parte 12

## Parte 12: Informes automáticos

Al cerrar la consulta, con el botón o por voz, generar el informe con la plantilla elegida, dejar que la médica lo revise y archivar la consulta. Las consultas cerradas solo admiten notas posteriores. Tests completos con la IA simulada.

- [x] Al cerrar: elegir plantilla (preseleccionada la predeterminada)
- [x] Generar el informe con la IA a partir de los mensajes de la consulta y la plantilla
- [x] Pantalla de revisión: la médica edita y confirma el informe
- [x] Al confirmar: se guarda el informe y la consulta queda cerrada y archivada
- [x] Cierre por voz: la transcripción de la nota detecta la orden de cierre en la misma llamada (sin gastar otra llamada) y abre la revisión
- [x] Notas posteriores en consultas cerradas

Tests:
- Con la IA simulada, cerrar genera un informe con las secciones de la plantilla
- Una nota "terminó la consulta, guardala y generá el informe" dispara el cierre
- Una nota normal no dispara el cierre
- La consulta cerrada no acepta mensajes y sí notas posteriores

Criterios de éxito:
- El informe nunca se guarda sin que la médica lo confirme
- Prueba manual completa: dictar, cerrar por voz, revisar y archivar

## Parte 13: Ficha del paciente

Pantalla del paciente con todo lo generado: informes, historia y consultas. Tests completos.

- [x] Ficha con datos del paciente, consultas ordenadas por fecha e informes
- [x] Abrir una consulta o un informe desde la ficha
- [x] Acceso a la ficha desde el chat del paciente (pestaña "Ficha" junto a "Chat")

Tests:
- La ficha muestra todas las consultas e informes del paciente en orden
- No muestra datos de otros pacientes

Criterios de éxito:
- La médica encuentra cualquier informe del paciente en dos toques o menos

## Parte 14: Resumen en el chat

En el chat del paciente, la médica pide un resumen y lo recibe en texto plano, generado a partir de su historia. Tests con la IA simulada.

- [x] Armar el contexto con los datos del paciente, consultas e informes (y las notas de la médica en el chat general)
- [x] Detectar el pedido de resumen ("resumime este paciente") y responder en texto plano
- [x] Guardar la respuesta como mensaje del chat general

Tests:
- Con la IA simulada, el pedido de resumen envía la historia completa en el contexto
- La respuesta se guarda en el chat y no contiene markdown

Criterios de éxito:
- Prueba manual con datos de prueba: el resumen menciona las consultas reales y no inventa diagnósticos

## Parte 15: Preguntas sobre el paciente

Responder en el chat general del paciente preguntas sobre su historia, usando las fechas de cada consulta. Tests con la IA simulada.

- [x] Reusar el contexto de la parte 14, con la fecha de cada consulta
- [x] Instrucción: responder solo con lo que está en la historia y decir cuando no hay datos
- [x] Responder cualquier pregunta enviada en el chat general (con signos de pregunta o palabra interrogativa al inicio; las notas no gastan IA)

Tests:
- El contexto incluye la fecha de cada consulta
- Con la IA simulada, la pregunta y la respuesta quedan en el chat

Criterios de éxito:
- Prueba manual: "¿cuándo fue la última consulta?" responde la fecha correcta; una pregunta sin datos responde que no hay información

## Parte 16: Importar desde markdown

Importar un archivo .md exportado de ChatGPT y crear el paciente con sus consultas separadas por fecha. Tests con archivos de ejemplo.

- [ ] Pedir al usuario un archivo real (anonimizado) para conocer el formato (pendiente: el parser cubre los formatos comunes, ver abajo)
- [x] Archivos de ejemplo en el repositorio, sin datos reales
- [x] Parser que separa las consultas por fecha
- [x] Pantalla de importación: elegir archivo, vista previa, confirmar
- [x] Crear el paciente y sus consultas cerradas

Formatos que reconoce: cada consulta empieza en un título con una fecha o en una línea que empieza con una fecha (con "Fecha:", "Consulta del" o "Control" delante como mucho). Fechas 12/03/2025, 12-3-25, 12.03.2025, 2025-03-12 y "12 de marzo de 2025". Las secciones con la misma fecha se juntan (en una conversación de ChatGPT la respuesta suele repetir la fecha). Nombre y documento se toman de "Paciente:" y "Documento:" si están antes de la primera fecha. Ejemplos en src/app/importar-exportar/ejemplos/.

Tests:
- Cada archivo de ejemplo produce el número esperado de consultas con sus fechas
- Un archivo sin fechas reconocibles muestra un mensaje claro

Criterios de éxito:
- El archivo real del usuario se importa correctamente

## Parte 17: Exportar a PDF

Exportar a un PDF todo lo de un paciente (historia e informes). Tests de generación del archivo.

- [ ] Confirmar la librería de PDF con el usuario (pendiente: ver abajo)
- [x] Generar el PDF en el cliente: datos del paciente, consultas por fecha e informes
- [x] Botón "Exportar PDF" en la ficha
- [x] Descarga en navegador y compartir en el celular

Sin librería por ahora: jsPDF (30 MB instalado, con dependencias opcionales como core-js y html2canvas) y pdfmake (12 MB) son dependencias pesadas, y imprimir a PDF desde el navegador no deja un archivo para compartir ni funciona en la app de Android. importar-exportar/pdf.ts genera un PDF de solo texto con Helvetica (fuente estándar, no se incrusta), que cubre tildes y eñes; si se prefiere una librería, se cambia solo ese archivo. Compartir usa la Web Share API (navigator.share con archivos), que no está en todos los navegadores: ahí solo aparece Descargar.

Tests:
- El PDF generado incluye el nombre del paciente y cada informe
- Funciona con un paciente sin informes

Criterios de éxito:
- El PDF se abre y se lee bien en el celular

## Parte 18: Registro de accesos

Registrar quién vio o cambió qué y cuándo, y mostrarlo a la médica. Tests completos contra el emulador.

- [x] Servicio de registro: usuario, acción (ver, crear, editar, cerrar, exportar), entidad y fecha del servidor
- [x] Registrar al abrir un paciente o una consulta y en cada cambio
- [x] Pantalla del registro, filtrable por paciente
- [x] Anotar en docs/DEUDA_TECNICA.md que el registro se escribe desde el cliente

Qué se registra: abrir un paciente o una consulta (ver), crear pacientes, consultas y plantillas, los mensajes del chat general y de las consultas (editar), cerrar una consulta, editar, borrar o elegir plantillas, importar y exportar. Cada cambio se guarda en el mismo lote de escritura que su entrada, así no hay cambios sin registrar. Las consultas importadas no tienen entrada propia: queda la de la importación.

Tests:
- Ver un paciente crea una entrada
- Cada tipo de cambio crea su entrada
- El registro no se puede editar ni borrar (regla)

Criterios de éxito:
- La médica puede ver quién accedió a un paciente y cuándo

## Parte 19: Calendario y Google Calendar

Agregar la agenda de citas sincronizada con Google Calendar, enviando solo el nombre y la hora. Desde una cita se abre la consulta del paciente. Tests con la API de Google simulada y una prueba manual con una cuenta real.

- [ ] Confirmar el sentido de la sincronización con el usuario (implementado: de la app a Google, en un solo sentido)
- [ ] Habilitar Google Calendar API y la pantalla de consentimiento OAuth (pasos del usuario, ver abajo)
- [x] Conectar la cuenta de Google de la médica con permiso de eventos
- [x] Agenda: vista del día y de la semana, crear, mover y cancelar citas
- [x] Sincronizar cada cambio con Google Calendar enviando solo nombre y hora
- [x] Desde una cita, abrir la consulta del paciente (o crearla)

Cómo funciona: la médica conecta Google Calendar desde la agenda con Google Identity Services, con permiso solo sobre los eventos (calendar.events). El permiso dura una hora y queda solo en la pestaña; no se guarda en el servidor. Cada evento lleva solo el nombre del paciente y la hora. Las citas agendadas sin conexión se envían al conectar; mover o cancelar una cita que ya está en Google pide conectar antes, para no dejar allá un evento viejo. Sin ID de cliente configurado, la agenda funciona sin Google.

Pasos del usuario en la consola de Google Cloud (proyecto glosar-3338d):
1. APIs y servicios > Biblioteca: habilitar Google Calendar API.
2. Google Auth Platform > Acceso a los datos: agregar el permiso https://www.googleapis.com/auth/calendar.events. Mientras la app esté en modo de prueba, agregar la cuenta de la médica como usuaria de prueba en Público.
3. APIs y servicios > Credenciales > ID de clientes OAuth 2.0 > "Web client (auto created by Google Service)": agregar en Orígenes autorizados de JavaScript http://localhost:4200, https://glosar-3338d.web.app y https://glosar-3338d.firebaseapp.com.
4. Copiar el ID de cliente de ese mismo cliente en googleClientId de src/environments/environment.ts y environment.development.ts (es público).

Tests:
- Con la API simulada, crear, mover y cancelar envían la llamada correcta
- El evento enviado contiene solo nombre y hora, nunca datos clínicos
- Abrir una cita lleva a la consulta del paciente

Criterios de éxito:
- Prueba manual con una cuenta real: la cita aparece, se mueve y se borra en Google Calendar

## Parte 20: Asistente general

Agregar el chat de órdenes, fuera de los pacientes, donde la IA usa function calling para crear citas, abrir consultas y listar las citas del día. Si la IA cambia datos, la pantalla se actualiza sola. Tests completos con la IA simulada.

- [x] Pantalla del asistente, accesible desde el inicio
- [x] Funciones: crear cita, abrir consulta nueva, listar citas del día, buscar paciente
- [x] Ejecutar la función pedida y devolver el resultado a la IA para la respuesta final
- [x] Si el paciente es ambiguo o no existe, preguntar antes de actuar
- [x] Las pantallas usan listeners en tiempo real para reflejar los cambios
- [x] Notas de voz también en este chat

Cómo funciona: cuatro funciones (buscar_paciente, crear_cita, abrir_consulta_nueva y citas_del_dia). La instrucción le da a la IA el día y la hora actuales y le pide buscar al paciente antes de actuar y preguntar si no aparece o hay más de uno; además, crear_cita y abrir_consulta_nueva rechazan un id de paciente que no existe. Abrir una consulta lleva al formulario de consulta nueva (con el motivo, si se dijo) para que la médica la confirme. Cada orden usa entre dos y tres llamadas a la IA (15 a 20 segundos con la cuota gratuita). La conversación vive en memoria: se pierde al recargar la app.

Prueba manual con la IA real (18/12/2026): "agendame a María el martes a las 10" agendó a María López el 22/12 a las 10:00, "¿a quién veo hoy?" respondió con la cita del día, "abrí una consulta nueva para Juan" abrió el formulario de Juan Pérez y "agendame a Pedro mañana a las 9" (no existe) preguntó sin agendar.

Tests:
- Con la IA simulada, cada orden llama a la función correcta con los argumentos correctos
- Un paciente ambiguo produce una pregunta, no una acción
- Una cita creada por el asistente aparece en la agenda sin recargar

Criterios de éxito:
- Prueba manual: "agendame a María el martes a las 10", "abrí una consulta nueva para Juan" y "¿a quién veo hoy?" funcionan

## Parte 21: Capacitor Android e iOS

Generar las apps de Android e iOS con Capacitor y verificar el micrófono y el login en dispositivos reales.

- [ ] Agregar las plataformas android e ios
- [ ] Permisos de micrófono (RECORD_AUDIO en Android, NSMicrophoneUsageDescription en iOS)
- [ ] Verificar el login dentro del WebView; si el proveedor elegido lo requiere, usar el plugin nativo de autenticación
- [ ] App Check para apps nativas (Play Integrity y App Attest)
- [ ] Script npm que hace build y `cap sync`

Tests:
- `ng test` y `npm run test:emu` siguen pasando
- Manual en Android real: login, nota de voz e informe
- Manual en iOS real: login y nota de voz

Criterios de éxito:
- Las apps instaladas en dispositivos reales hacen el flujo completo de una consulta

## Parte 22: Deploy

Publicar la PWA en Firebase Hosting y desplegar las reglas de seguridad. Prueba final de punta a punta en el celular de la médica.

- [ ] Revisar las reglas y la configuración de producción (sin emuladores)
- [ ] Desplegar firestore.rules, storage.rules e índices
- [ ] Desplegar Hosting
- [ ] Registrar el dominio de Hosting en App Check, Auth y OAuth de Google
- [ ] Usar el dominio de Hosting como `authDomain` y probar el login de Google en la PWA instalada en iOS
- [ ] Instalar la PWA en el celular de la médica
- [ ] Actualizar el README con los pasos de deploy

Tests:
- Todos los tests pasan antes del deploy
- Prueba de punta a punta en producción: login, paciente, consulta por voz, informe, resumen, cita, exportar PDF

Criterios de éxito:
- La médica usa la app en su celular sin asistencia para una consulta completa

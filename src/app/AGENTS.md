# src/app/

Código de la app Angular.

## Estructura

Una carpeta por funcionalidad, cada una con sus componentes, servicios y tests:

- auth/: login, cierre de sesión y guard
- pacientes/: lista, buscador, alta, chat general y ficha
- consultas/: chat de la consulta, cierre, notas posteriores e informes
- plantillas/: plantilla por defecto y plantillas propias
- ia/: servicio único de IA y contador de uso
- voz/: grabación de notas de voz
- calendario/: agenda y sincronización con Google Calendar
- cifrado/: frase secreta, clave de datos en memoria y cifrado de lo que identifica al paciente
- asistente/: chat de órdenes con function calling, dentro de una burbuja flotante (burbuja.ts, en app.html)
- registro/: registro de accesos
- importar-exportar/: importación de markdown (con eventos y plantilla propuestos por la IA, parte 30) y exportación a PDF y a FHIR R4
- evolucion/: medicación y paraclínica en el tiempo (pestaña Evolución, gráficos, anulaciones)
- adjuntos/: fotos y PDF de estudios (tapar, reducir, guardar cifrado en trozos, leer con la IA)
- guias/: guías clínicas (biblioteca, fragmentos, selección por año y palabras clave, respuestas y sugerencias con cita)
- shared/: modelo de datos (tipos), navegación (barra, Menú y Volver), avisos de carga y conexión, y piezas reutilizadas por dos o más funcionalidades
- testing/: preparación compartida de los tests contra los emuladores

Crear cada carpeta recién cuando se trabaje en su parte del plan.

## Convenciones

- Standalone components, signals, `inject()`, control flow (`@if`, `@for`) y rutas con carga diferida.
- Estado con signals; Firestore con listeners en tiempo real para que la pantalla se actualice sola (`rxResource` con `stream` cuando depende de parámetros de la ruta, que llegan como `input()`).
- Las llamadas a @angular/fire van dentro de un contexto de inyección (`enContexto` en cada servicio); si no, @angular/fire avisa y no registra la tarea pendiente.
- Toda la interfaz en español. Mobile first.
- Colores solo desde las variables de la paleta en src/styles.scss. Botones, formularios, listas y páginas usan las clases globales de ahí (`.pagina`, `.boton`, `.boton-secundario`, `.formulario`, `.lista`, `.encabezado`, `.plegable` para lo que se abre al tocarlo). Medidas en rem, para que la letra del sistema agrandada no corte nada.
- Nada de lógica en las plantillas HTML más allá de mostrar datos.
- Toda pantalla que lee datos muestra cargando, vacío y error. Leer `value()` de un `rxResource` con error lanza una excepción y la pantalla queda en blanco: primero `hasValue()`. El error se muestra con `<app-no-cargo>` (shared/no-cargo.ts); sin conexión lo avisa `<app-sin-conexion>` para toda la app. Un `toSignal` cuyo observable falla también lanza al leerlo: `catchError` o `rxResource`. Sin señal Firestore responde listas vacías, no errores: el texto de vacío pasa por `Conexion.siVacio` (shared/conexion.ts).

## IA

- Toda llamada a Gemini pasa por el servicio de ia/, que cuenta el uso y respeta el límite diario.
- La IA transcribe, ordena y resume. Nunca diagnostica ni interpreta imágenes.
- Nunca poner API keys de Gemini en el código. La configuración web de Firebase sí es pública por diseño.
- Los audios se envían en línea a Gemini y se descartan; se guarda solo el texto.
- Asistente (asistente/): cuatro funciones para Gemini (`buscar_paciente`, `crear_cita`, `abrir_consulta_nueva`, `citas_del_dia`). `IaService.conversar()` devuelve el turno crudo del modelo para reenviarlo tal cual en el pedido siguiente: Gemini necesita recibir su turno anterior completo (con la firma de razonamiento) para seguir una conversación con funciones.
- Seudonimización (shared/seudonimos.ts, parte 23): IaService recibe los seudónimos del paciente (`seudonimosDe`, o `SeudonimosDeVarios` en el asistente), reemplaza sus datos por marcadores antes de mandar y devuelve la respuesta con los datos reales, solo para mostrar.
- El texto clínico (mensajes, motivo, informe) se guarda seudonimizado: PacientesService y ConsultasService lo seudonimizan al guardar y lo devuelven con los datos reales al leer. El resto de la app trabaja siempre con el texto real.

## Datos

- Cada paciente guarda su `ownerId`. Toda consulta filtra por el dueño actual.
- Una consulta cerrada no se modifica: solo se agregan notas posteriores.
- A Google Calendar solo se envían las iniciales del paciente y la hora.
- Lo que identifica al paciente (nombre, documento, contacto) se guarda cifrado con la clave de la médica: se cifra y descifra solo en PacientesService. Las demás pantallas usan el `Paciente` ya descifrado. La app pide desbloquear (guard `conClave`) antes de cualquier pantalla con datos. Provisorio: si la médica todavía no creó su frase (Configuración), el guard abre la clave con `FRASE_PROVISORIA` sin pedir nada.
- En los tests contra los emuladores, `emuladores()` provee una clave ya desbloqueada; la ClaveService real se prueba en cifrado/.
- Plantillas (parte 24): las de los tipos de historia viven en plantillas/tipos.ts; las escalas (ítems, opciones y rangos) en plantillas/escalas.ts. La consulta guarda una copia de la plantilla al abrirse. El informe se pide en JSON (claves s0, s1... y c0, c1...) y se arma con consultas/secciones.ts, que también lo pasa a texto para la historia y el PDF. El puntaje de una escala siempre lo calcula el código.
- Medicación y paraclínica (parte 25): la IA las propone en la misma respuesta JSON del informe (evolucion/eventos.ts); la médica las corrige o descarta y se guardan en el lote del cierre (`ConsultasService.cerrar` llama a `EvolucionService.agregar`). La medicación a una fecha se calcula en el cliente (evolucion/evolucion.ts), sin los anulados; la historia que va a la IA usa el mismo cálculo.
- Faltantes y pendientes (parte 26): con las secciones de la plantilla, `IaService.transcribir` devuelve en la misma llamada las secciones cubiertas y los pendientes dictados. La consulta guarda los títulos en `seccionesCubiertas` (arrayUnion); los pendientes van en consultas/pendientes.service.ts (texto seudonimizado; solo se marcan hechos o descartados, no se borran). El aviso de secciones vacías al cerrar se calcula sobre el informe revisado, no sobre `seccionesCubiertas`: lo que importa es lo que se guarda.
- Historial importado (parte 30): las llamadas a la IA (eventos de todas las consultas en una llamada, plantilla propuesta en otra) se hacen después de crear el paciente, con sus seudónimos, y solo si la médica las pide (importar-exportar/historial-importado.ts). Los eventos confirmados van en lotes de consultas enteras de hasta 450 escrituras (`lotesDeEventos`), cada uno con su entrada `importar` del registro. La exportación FHIR (importar-exportar/fhir.ts) es una función pura sobre los datos ya leídos.
- Guías (parte 29): la guía y sus fragmentos se guardan y se borran en un lote. La IA recibe solo los fragmentos elegidos en el cliente (guias/guias.ts), numerados, y responde con los números que usó; las citas las arma la app con los datos guardados, y una respuesta o sugerencia sin un número válido se descarta. Sin fragmentos sobre el tema no se llama a la IA.
- Adjuntos (parte 27): solo en consultas abiertas. Una foto se reduce y se tapa (adjuntos/imagen.ts, canvas) antes de cualquier otra cosa: lo que se guarda y lo que va a la IA es la versión tapada. Un PDF sigue solo si la médica confirma que no tiene datos identificables. El contenido se cifra con la clave de la médica en trozos de 870 kB (adjuntos/trozos.ts) y se guarda en un lote con los metadatos y los resultados confirmados (`EvolucionService.agregarResultados`, con `adjuntoId`).
- Modo en vivo (parte 28, voz/en-vivo.ts): tramos de 60 segundos con el micrófono abierto (voz/grabadora-en-tramos.ts, un MediaRecorder por tramo y Wake Lock). Los tramos se transcriben de a uno, en orden, con un reintento; cada 3 tramos, `IaService.faltantes` (texto seudonimizado) actualiza secciones y pendientes. Los mensajes se guardan con origen `vivo`. Cada tramo cuenta como uso para el bloqueo de 30 minutos (`ClaveService.enUso`), y mientras graba (hasta procesar el último tramo) no se puede cerrar la consulta ni volver al paciente: salir de la página perdería lo grabado.
- Todo cambio se guarda con `RegistroService.guardar` (registro/), que lo escribe en un lote junto con su entrada del registro de accesos. Abrir un paciente o una consulta se registra con `registrar`.

## Tests

- Junto al código (`*.spec.ts`), con Vitest (`ng test`).
- Los que tocan Firebase se llaman `*.emu.spec.ts` y corren contra los emuladores (`npm run test:emu`), de a un archivo por vez. La preparación común está en testing/emuladores.ts; `clearFirestore()` borra también `medicos`, así que hay que habilitar las médicas antes de cada test.
- La IA y Google Calendar siempre se simulan. La IA se simula reemplazando el token `MODELO_IA` de ia/ia.service.ts.

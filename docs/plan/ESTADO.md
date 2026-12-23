# Estado

**Fase activa:** 3, docs/plan/PLAN_FASE-3.md

| Fase | Objetivo | Estado | Aprendizaje |
|---|---|---|---|
| MVP (partes 1 a 20) | Documentar consultas hablando, con informes, agenda y asistente | hecha, sin cierre formal | Por definir |
| 2 (partes 21 a 30) | Pedidos de la médica del 20/12/2026: cifrado, seudonimización, VGI, Evolución, adjuntos, modo en vivo, guías, FHIR | hecha, sin cierre formal; pruebas humanas pendientes | Por definir |
| 3 (partes 1 a 6) | Usabilidad en el celular, con la menor cantidad de toques | en curso | |

Plan de las dos primeras: docs/plan/cerrados/PLAN_MVP_Y_FASE2.md.

## Mapa de fases

| Fase | Objetivo | Hipótesis | Depende de |
|---|---|---|---|
| 4 | Publicar y probar con la médica (ex parte 32): revisar reglas y configuración de producción, quitar /prueba-ia, desplegar reglas, índices y Hosting, dominio en App Check, Auth y OAuth, `authDomain` y login en la PWA de iOS, instalar en su celular, README de deploy | Por definir | fase 3 |
| 5 | Apps nativas con Capacitor (ex parte 31): plataformas, micrófono, login en el WebView, App Check nativo, script de build y sync. Con `/pasar-a-mobile` | Por definir | fase 4 y un motivo concreto para ser nativa |

## Ideas sin ubicar

- Ícono propio de la app (hoy el de Angular): parte 2
- Cargar guías en PDF con pdfjs-dist (dependencia nueva, necesita aprobación): parte 29
- Nombrar las reglas R1 a R15 de DOMINIO.md en los tests que ya las cubren: adopción del método
- Lint: no hay; agregar angular-eslint es una dependencia nueva. Hasta entonces `verificar` no tiene paso de lint: adopción del método
- firebase.json todavía configura Storage (reglas y emulador) aunque la app no lo usa: adopción del método
- asistente/asistente.service.ts: la descripción de `abrir_consulta_nueva` y su aviso hablan de un formulario que desde la parte 3 no existe. Cambiarlos es cambiar el prompt (hay que correr evals/ con la IA real): fase 4
- Mejoras de uso que quedaron afuera del repaso (fase 3, parte 5): la plantilla VGI como lectura con secciones plegadas; "Hoy" elegido en Evolución parece el botón principal; avisar "Se guarda cuando vuelva la señal" al guardar sin conexión; el chat vacía el texto antes de saber si se guardó; la Ficha repite datos del encabezado
- Mejoras de la burbuja (revisor-ux, fase 3, parte 6): un punto cuando el asistente respondió o falló con el chat cerrado; en Nuevo paciente a 360 px pisa la esquina de "Cancelar" hasta que se baja; con el chat abierto sobre un formulario a medio cargar, una orden que cambia de pantalla pierde lo escrito; el aviso al cerrar grabando dice "salir" y ella tocó "Cerrar"; un micrófono como ícono en lugar del globo; capturas del error y de escribir

## Decisiones a confirmar

| Decisión provisoria | Quién confirma | Fase |
|---|---|---|
| Tareas clave T2 (consultar la historia) y T3 (organizar el día), propuestas al adoptar el método | usuario | 3 |
| Paleta de colores (hoy provisoria en src/styles.scss) | usuario | 3 |
| Límite diario de IA en 500 (RPM real 15; RPD a confirmar en AI Studio) | usuario | 4 |
| Calendario sincronizado en un solo sentido, de la app a Google | usuario | MVP |
| PDF propio sin librería (jsPDF y pdfmake son pesadas); compartir con Web Share API donde exista | usuario | MVP |
| Frase secreta de 12 caracteres o más y bloqueo a los 30 minutos sin uso | usuario | 2 |
| Frase provisoria (pedido del 22/12/2026): antes de pacientes reales, crear la frase y decidir si se vuelve a exigir al entrar (DEUDA_TECNICA.md) | usuario | 4 |
| Tramos de 60 segundos en el modo en vivo | usuario | 2 |
| Navegación (parte 1 de la fase 3): Menú como panel (en el celular, desde la izquierda); la barra se esconde en el celular mientras se escribe; Volver solo en pantallas internas; "Cerrar sesión" también en Sin acceso y Desbloquear, que ya no tienen encabezado | usuario | 3 |
| Pacientes (parte 2 de la fase 3): sin pacientes no se muestra el buscador; "Crear «lo escrito»" lo pasa como documento si son solo números (en el estado de la navegación, nunca en la URL); el documento abre el teclado numérico, que en iOS no tiene punto, guion ni letras (un pasaporte extranjero no se puede escribir); en el celular "Nueva consulta" queda fija abajo, sobre la barra; las consultas muestran la fecha sin la hora; al guardar un paciente nuevo, Volver no regresa al formulario | usuario | 3 |
| Documentar hablando (parte 3 de la fase 3): Nueva consulta abre sin formulario y se corrige en "Cambiar datos" (plegado); "ya hay una abierta de hoy" se ofrece también desde una cita (Continuar la vincula a esa); la nota de voz que falla queda en memoria hasta Reintentar o Descartar, y se pierde al recargar la página; salir mientras graba lo pregunta con la ventana del navegador; con la consulta abierta, escribir queda en "Escribir" y se pliega al enviar | usuario | 3 |
| Cerrar, consultar y organizar el día (parte 4 de la fase 3): el informe se genera solo al entrar al cierre (el pedido de cierre por voz ya no necesita marca propia) y el borrador queda en memoria hasta confirmar o "Generar de nuevo": volver y entrar otra vez no llama de nuevo a la IA (una vez por consulta, no por entrada), avisa si después cambian las notas o los datos de la consulta y, si cambió la plantilla, no deja cerrar hasta armarlo de nuevo, y se olvida con la clave (salir, recargar o 30 minutos sin uso); sin notas ofrece volver o "Completar sin la IA"; "Generar de nuevo" avisa con un texto fijo, sin preguntar; cerrada, la misma pantalla muestra el informe y el PDF ya armado ("Compartir PDF" donde el navegador lo permite, si no "Descargar PDF"), y el registro anota la exportación al descargar o compartir, no al armar el PDF; en la Ficha la historia va antes que adjuntos y exportar, y el PDF de cada consulta queda dentro de su informe; en la agenda todas las citas dicen "Abrir consulta", también las que todavía no tienen; los ejemplos del asistente dejan el pedido escrito, sin mandarlo; en Evolución, hoy y las fechas de las últimas 4 consultas se eligen con un toque, y "Otra fecha" abre el calendario; el seed carga dos citas de hoy | usuario | 3 |
| Repaso (parte 5 de la fase 3): sin conexión, una sola franja arriba en toda la app ("Dejá la app abierta": lo guardado sin señal se pierde si se cierra); el título de la consulta es el nombre del paciente; en la agenda se destaca solo la cita en curso o la próxima; en el cierre, "Ya lo revisé" saca el aviso de cambios sin volver a llamar a la IA; en Evolución los estudios son tarjetas y no una tabla (con la letra grande no entraba); las guías ya no muestran la cantidad de fragmentos; el registro dice "Abriste..."; en la Ficha, Exportar queda plegado; salir de una plantilla con cambios lo pregunta con la ventana del navegador; el modo en vivo ya no muestra cuánta IA se usó (el aviso aparece solo desde el 80 %) | usuario | 3 |
| Plantillas de Medicina interna, Emergencia y Seguimiento geriátrico (provisorias) | médica | 2 |
| Guías a cargar; secciones desde los títulos de markdown (sin títulos: "Introducción" partida por párrafos); "según las guías" responde solo con fragmentos, sin la historia; sugerencias con un botón, sin guardarse ni pasar al informe | médica | 2 |
| Pfeiffer a Yesavage: si el umbral son errores o aciertos. Hoy la app muestra las dos escalas y decide la médica | médica | 2 |
| Rangos de escalas: Pfeiffer por errores (0-2 normal, 3-4 leve, 5-7 moderado, 8-10 importante); Yesavage "mayor a 10" como 10 o más; Lawton con cada actividad en 1 o 0 | médica | 2 |
| Notas de voz: la IA escribe [NOMBRE] por cualquier nombre de persona y así se ve en el chat | médica | 2 |
| Secciones cubiertas: las marca solo la transcripción de notas de voz; la médica marca o desmarca tocando | médica | 2 |
| Pendientes del dictado: se guardan sin confirmar, marcados "(del dictado)", y la médica descarta los que sobran | médica | 2 |
| Modo en vivo: cómo se obtiene el consentimiento del paciente (la app no lo pide ni lo registra); grabar cuenta como uso para el bloqueo de 30 minutos | médica | 2 |
| Paraclínica: coma decimal y punto de miles ("1.234" es 1234; "0.012" y "1.05" son decimales) | médica | 2 |
| Asistente en burbuja (parte 6 de la fase 3): con el chat abierto el resto de la pantalla espera, también en escritorio (tocar afuera lo cierra), para no grabar dos cosas a la vez; la conversación se olvida al salir o a los 30 minutos sin uso (con la frase creada); si la orden termina con el chat cerrado, no cambia de pantalla y deja "Ir a la consulta" | usuario | 3 |

## Decisiones tomadas

| Fecha | Decisión | Motivo |
|---|---|---|
| parte 4 | Login con Google | elegido por el usuario |
| 21/12/2026 | Modelo de datos v2 aprobado (detalle en MODELO_DATOS.md, "Decisiones tomadas") | parte 21 |
| 22/12/2026 | La app se abre sin frase hasta que la médica la crea en Configuración | pedido del usuario, para probar el producto |
| 22/12/2026 | Adopción del Método RodriAI; el plan de partes 1 a 32 pasa a cerrados | ordenar documentos y medir usabilidad |
| 22/12/2026 | La fase 3 se abre con más de 5 pruebas humanas pendientes; se hacen al terminarla | pedido del usuario: no conviene probar pantallas que van a cambiar |
| 23/12/2026 | El asistente deja de ser un destino de la barra: es una burbuja abajo a la derecha que abre un chat flotante, con Grabar primero. Va como parte 6 de la fase 3, antes de las pruebas humanas | pedido del usuario |
| 23/12/2026 | En escritorio la barra superior va a la izquierda y sin íconos, y el contenido usa todo el ancho | pedido del usuario |
| 23/12/2026 | En escritorio el Menú deja de ser un botón de la barra: queda siempre a la vista, fijo a la izquierda | pedido del usuario |
| 23/12/2026 | En el celular el Menú pasa de la barra inferior a arriba a la izquierda; abajo quedan Pacientes, Agenda y Asistente | pedido del usuario: es donde lo tienen las demás apps |
| 22/12/2026 | Navegación: barra inferior con Pacientes, Agenda, Asistente y Menú (tres rayitas) en el celular; barra superior en escritorio | pedido del usuario: usuarias poco acostumbradas a la tecnología, pocos toques |

## Pruebas humanas pendientes

Con más de 5 pendientes no se abre otra fase.

| Prueba | Quién | Dispositivo | Fase |
|---|---|---|---|
| Nota de voz en Safari iOS como PWA: graba audio/mp4 y Gemini lo transcribe | usuario | iPhone | MVP |
| Importar el historial real de ChatGPT (anonimizado o inventado) y ver su medicación en Evolución | médica | cualquiera | MVP y 2 |
| Google Calendar: habilitar la API y la pantalla de consentimiento OAuth (pasos en el plan cerrado, parte 19), y con una cuenta real ver la cita aparecer, moverse y borrarse | usuario | navegador | MVP |
| Desbloqueo en el celular de la médica (/prueba-ia, "Medir desbloqueo"; si pasa de 2 s, consultar) y entrar desde otro dispositivo con su frase y ver todo | médica | su celular | 2 |
| Cargar pacientes inventados en producción desde Importar paciente, ya cifrados | médica | su celular | 2 |
| VGI dictada sin decir el tipo, con Gemini real: informe en formato VGI y cada nota marca sus secciones | médica | su celular | 2 |
| Pestaña Evolución en el celular: qué tomaba en una fecha en dos toques | médica | su celular | 2 |
| Foto de un análisis: tapar el nombre con el dedo y ver los valores en Evolución | médica | su celular | 2 |
| 10 minutos en modo en vivo, transcritos en orden y con faltantes actualizados (Wake Lock, Safari y Chrome) | médica | su celular | 2 |
| Pregunta sobre el tema de una guía real cargada: responde citando guía y año | médica | cualquiera | 2 |
| Pasar un Bundle FHIR exportado por el validador oficial (validator_cli.jar) | usuario | PC | 2 |
| Cierre, agenda y asistente en el celular (parte 4): "Compartir PDF" abre el menú de compartir en Android Chrome y en la PWA del iPhone; cuánto tarda el informe real con Gemini y si "Armando el informe..." alcanza para esperar; si entiende que las secciones punteadas se tocan para corregir; Grabar en el asistente | usuario | Android y iPhone | 3 |
| Consulta en el celular (parte 3): permiso de micrófono la primera vez en Android e iOS; grabar, cortar la red, Detener y Reintentar con una mano; el contador y el rojo de "Detener" al sol; el aviso al salir grabando en la PWA de iOS; una grabación de más de 5 minutos | usuario | Android y iPhone | 3 |
| Burbuja y chat del asistente (parte 6): con el teclado abierto se ve lo que escribe, el botón atrás lo cierra y una nota de voz real agenda | usuario | Android y iPhone | 3 |
| T1, T2 y T3 completas en su celular (parte 5); anotar dónde dudó. De paso: abrir la app instalada en modo avión y usarla con la letra del sistema grande | usuario | Android y iPhone | 3 |
| T1 en su celular, sin ayuda ni explicación previa (parte 5). Anotar toques, tiempo y dónde dudó | médica | su celular | 3 |
| Encontrar la agenda y un informe anterior sin haber visto nunca la app (parte 5) | alguien nuevo | cualquier celular | 3 |

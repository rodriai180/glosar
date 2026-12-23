# Estado

**Fase activa:** 3, docs/plan/PLAN_FASE-3.md

| Fase | Objetivo | Estado | Aprendizaje |
|---|---|---|---|
| MVP (partes 1 a 20) | Documentar consultas hablando, con informes, agenda y asistente | hecha, sin cierre formal | Por definir |
| 2 (partes 21 a 30) | Pedidos de la médica del 20/12/2026: cifrado, seudonimización, VGI, Evolución, adjuntos, modo en vivo, guías, FHIR | hecha, sin cierre formal; pruebas humanas pendientes | Por definir |
| 3 (partes 1 a 5) | Usabilidad en el celular, con la menor cantidad de toques | en curso | |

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
- Revisión de la parte 1, no bloqueante. Consulta abierta: el título queda medio tapado por el Volver fijo y Nueva consulta no tiene Volver arriba: parte 3
- Revisión de la parte 1, no bloqueante. Menú: "IA hoy" en 16 px con el color de las filas y "Cerrar sesión" como fila propia; Volver con el mismo margen arriba, fijo o no; test de "Entrar con otra cuenta" en Sin acceso; la barra vuelve a mostrarse al navegar con un campo enfocado (navegacion.ts); restaurar `showModal` y `close` en navegacion.spec.ts: parte 5
- Revisión de la parte 2, no bloqueante. Paciente con consulta abierta: "Abierta · Continuar" compite con "Nueva consulta" (dos botones rellenos): parte 3. Inicio sin resultados: ocultar "Nuevo paciente" de arriba y decir "con esa búsqueda" si se buscó un documento; Nuevo paciente: Guardar apagado no dice qué falta: parte 5
- Revisión de la parte 3, no bloqueante. Consulta: mostrar el nombre del paciente en el título; si se toca "Escribir" sin querer, volver a "Grabar" grande sin tener que mandar algo; aviso de fallo más corto (ocupa un tercio de la pantalla); qué pasa al tocar "Escribir" o "Cerrar consulta" mientras graba (test o desactivarlos): parte 5
- asistente/asistente.service.ts: la descripción de `abrir_consulta_nueva` y su aviso hablan de un formulario que desde la parte 3 no existe. Cambiarlos es cambiar el prompt (hay que correr evals/ con la IA real): fase 4
- Revisión de la parte 4, no bloqueante. Cerrar consulta: "Generar de nuevo" pisa una sección abierta para corregir (cerrar la edición al regenerar). Build: el inicial quedó en 998 kB, a 2 kB del aviso de 1 MB. Agenda: botón lleno solo en la cita en curso o la próxima; "Mover" y "Cancelar cita" subrayados parecen links; día vacío con acción para agendar. Ficha: las consultas de la historia no muestran que se tocan ("Ver informe" o flecha). Agenda: "Nueva cita" arriba, junto al título, y el error de mover o cancelar en la cita que falló. Cierre: acortar el texto de borrador; con la plantilla cambiada, avisar que "Completar sin la IA" también reemplaza lo corregido (lo primero a resolver); "Reintentar" muestra que está cargando; sin notas, el aviso de cambios no ofrece generar; poder dar por revisado ese aviso; salir mientras se regenera pierde la respuesta nueva y queda el borrador anterior. Consulta (consulta.ts): lee `consulta.value()` sin rama de error, así que si no carga no muestra nada: parte 5
- e2e/sesion.setup.ts: el ingreso por la ventana emergente del emulador de Auth a veces no termina (en la parte 3 falló los 3 intentos una vez y pasó al volver a correr). Hace que `npm run ux` falle sin motivo. El 23/12/2026 también se agotó una vez la espera de /desbloquear en `asistente` (escritorio) y pasó 6 de 6 al repetirlo: parte 5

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
| Navegación (parte 1 de la fase 3): Menú como panel desde la derecha; la barra se esconde en el celular mientras se escribe; Volver solo en pantallas internas; "Cerrar sesión" también en Sin acceso y Desbloquear, que ya no tienen encabezado | usuario | 3 |
| Pacientes (parte 2 de la fase 3): sin pacientes no se muestra el buscador; "Crear «lo escrito»" lo pasa como documento si son solo números (en el estado de la navegación, nunca en la URL); el documento abre el teclado numérico, que en iOS no tiene punto, guion ni letras (un pasaporte extranjero no se puede escribir); en el celular "Nueva consulta" queda fija abajo, sobre la barra; las consultas muestran la fecha sin la hora; al guardar un paciente nuevo, Volver no regresa al formulario | usuario | 3 |
| Documentar hablando (parte 3 de la fase 3): Nueva consulta abre sin formulario y se corrige en "Cambiar datos" (plegado); "ya hay una abierta de hoy" se ofrece también desde una cita (Continuar la vincula a esa); la nota de voz que falla queda en memoria hasta Reintentar o Descartar, y se pierde al recargar la página; salir mientras graba lo pregunta con la ventana del navegador; con la consulta abierta, escribir queda en "Escribir" y se pliega al enviar | usuario | 3 |
| Cerrar, consultar y organizar el día (parte 4 de la fase 3): el informe se genera solo al entrar al cierre (el pedido de cierre por voz ya no necesita marca propia) y el borrador queda en memoria hasta confirmar o "Generar de nuevo": volver y entrar otra vez no llama de nuevo a la IA (una vez por consulta, no por entrada), avisa si después cambian las notas o los datos de la consulta y, si cambió la plantilla, no deja cerrar hasta armarlo de nuevo, y se olvida con la clave (salir, recargar o 30 minutos sin uso); sin notas ofrece volver o "Completar sin la IA"; "Generar de nuevo" avisa con un texto fijo, sin preguntar; cerrada, la misma pantalla muestra el informe y el PDF ya armado ("Compartir PDF" donde el navegador lo permite, si no "Descargar PDF"), y el registro anota la exportación al descargar o compartir, no al armar el PDF; en la Ficha la historia va antes que adjuntos y exportar, y el PDF de cada consulta queda dentro de su informe; en la agenda todas las citas dicen "Abrir consulta", también las que todavía no tienen; los ejemplos del asistente dejan el pedido escrito, sin mandarlo; en Evolución, hoy y las fechas de las últimas 4 consultas se eligen con un toque, y "Otra fecha" abre el calendario; el seed carga dos citas de hoy | usuario | 3 |
| Plantillas de Medicina interna, Emergencia y Seguimiento geriátrico (provisorias) | médica | 2 |
| Guías a cargar; secciones desde los títulos de markdown (sin títulos: "Introducción" partida por párrafos); "según las guías" responde solo con fragmentos, sin la historia; sugerencias con un botón, sin guardarse ni pasar al informe | médica | 2 |
| Pfeiffer a Yesavage: si el umbral son errores o aciertos. Hoy la app muestra las dos escalas y decide la médica | médica | 2 |
| Rangos de escalas: Pfeiffer por errores (0-2 normal, 3-4 leve, 5-7 moderado, 8-10 importante); Yesavage "mayor a 10" como 10 o más; Lawton con cada actividad en 1 o 0 | médica | 2 |
| Notas de voz: la IA escribe [NOMBRE] por cualquier nombre de persona y así se ve en el chat | médica | 2 |
| Secciones cubiertas: las marca solo la transcripción de notas de voz; la médica marca o desmarca tocando | médica | 2 |
| Pendientes del dictado: se guardan sin confirmar, marcados "(del dictado)", y la médica descarta los que sobran | médica | 2 |
| Modo en vivo: cómo se obtiene el consentimiento del paciente (la app no lo pide ni lo registra); grabar cuenta como uso para el bloqueo de 30 minutos | médica | 2 |
| Paraclínica: coma decimal y punto de miles ("1.234" es 1234; "0.012" y "1.05" son decimales) | médica | 2 |

## Decisiones tomadas

| Fecha | Decisión | Motivo |
|---|---|---|
| parte 4 | Login con Google | elegido por el usuario |
| 21/12/2026 | Modelo de datos v2 aprobado (detalle en MODELO_DATOS.md, "Decisiones tomadas") | parte 21 |
| 22/12/2026 | La app se abre sin frase hasta que la médica la crea en Configuración | pedido del usuario, para probar el producto |
| 22/12/2026 | Adopción del Método RodriAI; el plan de partes 1 a 32 pasa a cerrados | ordenar documentos y medir usabilidad |
| 22/12/2026 | La fase 3 se abre con más de 5 pruebas humanas pendientes; se hacen al terminarla | pedido del usuario: no conviene probar pantallas que van a cambiar |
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

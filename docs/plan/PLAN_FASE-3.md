# PLAN FASE 3: que una médica la use sin pensar

**Por qué ahora:** las funciones están, pero la app se siente como una página web con links. 21 de 23 pantallas fallan en el celular (DIAGNOSTICO_UX.md) y documentar una consulta lleva 9 toques más escribir el motivo.
**Hipótesis:** si la app abre en los pacientes, tiene una navegación fija y pide menos toques, una médica poco acostumbrada a la tecnología documenta una consulta sola en el primer intento. Se comprueba con las pruebas `(humano)` de la parte 5.
**Tareas clave que mejora:** T1, T2 y T3.
**Límite:** 6 partes, para correr con `npm run fase`. La 6 la sumó el usuario el 23/12/2026, antes de las pruebas humanas.

Reglas de esta fase:
- No se agregan funciones, dependencias ni campos al modelo de datos. No se tocan firestore.rules ni producción.
- Ante la duda, sacar o esconder antes que agregar. Lo que se usa poco va al Menú.
- Siguen valiendo todas las reglas de DOMINIO.md, sobre todo R3, R6, R9 y R14.
- Las fallas de `npm run ux` que son de una parte posterior se anotan en `PENDIENTES` de e2e/ux.spec.ts con el número de parte. Cada parte borra las suyas; la 5 deja la lista vacía. Es la única forma permitida de saltear una medida.
- Casilla `[x]` solo cuando está hecho y probado, en el mismo commit. Las `(humano)` no frenan el loop.

## Parte 1: Navegación fija

Objetivo: la médica llega a cualquier lado sin leer una fila de links.

Celular (menos de 768 px):

```
┌──────────────────────────────┐
│ Pacientes      [+ Nuevo]     │
│ [ Buscar por nombre o doc. ] │
│ ┌──────────────────────────┐ │
│ │ María López              │ │
│ └──────────────────────────┘ │
├──────────────────────────────┤
│ Pacientes Agenda Asistente ☰ │
└──────────────────────────────┘
```

- [x] Componente de navegación propio en src/app/shared/, visible solo con sesión, acceso y clave abierta
- [x] Celular: barra inferior fija con Pacientes, Agenda, Asistente y Menú (tres rayitas). Ícono con su texto siempre visible, y el destino actual marcado
- [x] Menú: panel con filas grandes en este orden: Importar paciente, Plantillas de informe, Guías clínicas, Configuración, Registro de accesos, uso de IA de hoy y Cerrar sesión. Cierra tocando afuera, con Escape y con el botón atrás; al abrirse recibe el foco
- [x] Escritorio (768 px o más): los mismos destinos en una barra superior, y Menú con el resto. El contenido no cambia de lugar al navegar
- [x] Se quita la fila de links del inicio y "Cerrar sesión" del encabezado. El uso de IA pasa al Menú y solo aparece como aviso en pantalla desde el 80 % (R13)
- [x] La barra se oculta en la consulta abierta y al cerrarla: ahí manda la grabación. Queda "Volver" arriba
- [x] Volver: un solo componente con flecha y texto, de 44 px, igual en todas las pantallas internas
- [x] Respeta el área segura del iPhone (`viewport-fit=cover` y `env(safe-area-inset-bottom)`), y la barra no tapa contenido ni el campo activo con el teclado abierto
- [x] e2e/ux.spec.ts: la excepción de links dentro de párrafos vale solo si el párrafo tiene texto propio, no si es una fila de links. Se agregan las pantallas "menu" y la lista `PENDIENTES`
- [x] Tests: la barra marca el destino, el menú abre y cierra, no aparece sin sesión ni sin clave

Criterio de éxito: desde cualquier pantalla con barra, Pacientes, Agenda y Asistente a 1 toque y todo lo demás a 2. `npm run verificar` pasa.

## Parte 2: Pacientes, la primera pantalla

Objetivo: abrir la app, ver a los pacientes y entrar a uno con un toque.

- [x] styles.scss: todos los campos a 16 px y altura mínima de 44 px, con la etiqueta encima. Se resuelve una vez para las 7 pantallas que fallan
- [x] El buscador queda visible al desplazar la lista, tiene botón para borrar y filtra mientras se escribe. No abre el teclado solo
- [x] Tarjeta de paciente: nombre grande y documento abajo; toda la tarjeta se toca
- [x] Sin pacientes: un mensaje corto con dos acciones, Nuevo paciente e Importar paciente
- [x] Sin resultados: "No hay pacientes con ese nombre" y la acción de crearlo con lo que se escribió
- [x] Cargando, error con "Reintentar" y sin conexión, cada uno con su mensaje
- [x] Nuevo paciente: a la vista solo lo obligatorio; el resto detrás de "Agregar más datos". Teclado numérico para documento y teléfono. Al guardar, entra directo al paciente
- [x] Paciente: "Nueva consulta" es la acción principal, a lo ancho y al alcance del pulgar. Las cuatro pestañas entran a 360 px sin cortarse
- [x] Las consultas de la lista muestran fecha, motivo y si está abierta. Una abierta se destaca con "Continuar"

Criterio de éxito: de abrir la app a estar en un paciente, 1 toque (T2). `npm run verificar` pasa.

## Parte 3: Documentar hablando

Objetivo: elegir el paciente y empezar a grabar, sin formularios en el medio.

Camino de T1, de 9 toques más escribir a 6 sin escribir:

```
paciente > Nueva consulta > Grabar > Detener > Cerrar consulta > Confirmar
```

- [x] "Nueva consulta" abre la consulta directamente con valores por defecto: ahora, tipo de historia de la última consulta (o el primero), su plantilla y tipo "Control". El motivo deja de ser obligatorio en la pantalla
- [x] Un doble toque no crea dos consultas. Si ya hay una abierta de hoy con el mismo paciente, ofrece continuarla
- [x] Desde una cita o el asistente se conservan la fecha, el motivo y el vínculo. Si la consulta se crea pero falla el vínculo, se entra igual y se avisa aparte (hallazgo abierto en DEUDA_TECNICA.md)
- [x] Dentro de la consulta, "Cambiar datos" permite corregir fecha, tipo, plantilla y motivo mientras está abierta
- [x] La consulta tiene una acción principal: un botón grande y fijo "Grabar", al alcance del pulgar. Grabando muestra "Detener", el tiempo y un cambio visible de estado. Escribir una nota queda al lado, más chico
- [x] Modo en vivo, adjuntar, sugerencias, faltantes y pendientes se agrupan en "Más opciones", con la cantidad de faltantes y pendientes a la vista
- [x] Si falla la transcripción: mensaje claro y "Reintentar" sin volver a grabar, con el audio solo en memoria (R8)
- [x] Salir mientras graba avisa antes de perder la grabación
- [x] Sin permiso de micrófono: explica en palabras simples cómo darlo y ofrece escribir

Criterio de éxito: `npm run verificar` pasa y, desde el inicio, la médica está grabando en 3 toques.

## Parte 4: Cerrar, consultar y organizar el día

Objetivo: terminar la consulta y encontrar lo anterior sin buscar.

- [x] "Cerrar consulta" empieza a generar el informe sola, una vez por entrada, y muestra que está trabajando. "Generar de nuevo" queda como acción secundaria y avisa que reemplaza lo corregido
- [x] Sin notas en la consulta no llama a la IA: lo explica y ofrece volver
- [x] El informe se muestra para leer; se toca una sección para corregirla. Se ve que es un borrador hasta confirmar (R9)
- [x] "Confirmar y cerrar" fijo abajo. Si está deshabilitado, dice qué falta
- [x] Al cerrar, muestra el informe con dos acciones: Compartir PDF y Volver al paciente
- [x] Un informe anterior o la medicación en una fecha: 2 toques desde el paciente (T2)
- [x] Agenda: abre en hoy, con hora y paciente grandes. "Abrir consulta" es la acción principal de la cita; Mover y Cancelar quedan en segundo plano. El formulario de cita aparece al tocar "Nueva cita"
- [x] Asistente: botón de grabar como en la consulta y tres ejemplos que se pueden tocar. Un error de Google dice que hay que reconectar (hallazgo abierto en DEUDA_TECNICA.md)

Criterio de éxito: T1 en 6 toques, T2 en 2 desde el paciente, ver el día en 1 (T3). `npm run verificar` pasa.

## Parte 5: Repaso completo con ojos de médica

Objetivo: que ninguna pantalla haga dudar.

- [ ] e2e/tareas.spec.ts hace T1, T2 y T3 a 360 px contando los toques, y falla si pasan los de UX.md. El micrófono y la IA se simulan; nunca se llama a la real
- [ ] `PENDIENTES` de e2e/ux.spec.ts está vacía y las 25 pantallas pasan en los tres tamaños
- [ ] `revisor-ux` mira la captura de celular de todas las pantallas, no solo las tocadas. Sus bloqueantes quedan resueltos
- [ ] Cada pantalla tiene una sola acción principal. Lo que nadie necesita a diario queda plegado
- [ ] Textos: frases cortas, en palabras de una médica, con el mismo nombre para cada cosa en toda la app (glosario de DOMINIO.md). Sin términos técnicos: "frase secreta" y "registro de accesos" explican en una línea para qué sirven
- [ ] Plantillas, guías, importar, registro y configuración usan los mismos componentes y espacios. El registro agrupa por día
- [ ] Vacío, cargando, error y sin conexión comprobados en las 10 pantallas principales
- [ ] Con la letra del sistema al 130 % nada se corta ni se tapa
- [ ] UX.md, AGENTS.md de src/app y DEUDA_TECNICA.md coinciden con lo que quedó
- [ ] (humano) Rodrigo: T1, T2 y T3 en su celular; anotar dónde dudó
- [ ] (humano) La médica hace T1 en su celular, sin ayuda ni explicación previa. Anotar toques, tiempo y dónde dudó
- [ ] (humano) Alguien que nunca vio la app encuentra la agenda y un informe anterior

Criterio de éxito: `npm run verificar` pasa sin excepciones y `revisor-ux` devuelve APROBADO sobre todas las pantallas.

## Parte 6: Asistente en una burbuja

Objetivo: pedirle algo al asistente desde cualquier pantalla, hablando y sin salir de ella.

- [x] El asistente deja de ser un destino de la barra. En el celular quedan Pacientes y Agenda abajo, y el Menú arriba; en escritorio, Pacientes y Agenda
- [x] Una burbuja abajo a la derecha en todas las pantallas con barra. Bajando hasta el final, no tapa ningún botón. En la consulta abierta y su cierre no aparece: ahí manda el Grabar de la consulta
- [x] Al tocarla se abre un chat flotante sobre la pantalla: una ventana en la esquina en escritorio, casi toda la pantalla en el celular. Lo cierran "Cerrar", tocar afuera, Escape y el botón atrás
- [x] Grabar es la acción principal y espera el toque: nunca empieza a grabar solo. Escribir queda en segundo plano
- [x] Al cerrarlo se conserva la conversación. Cerrar mientras graba avisa antes, y si se cierra, el micrófono se apaga (R8)
- [x] La orden que lleva a otra pantalla cierra el chat y va
- [x] El chat abierto está en e2e/ux.spec.ts y T3 se cuenta desde la burbuja
- [ ] (humano) Rodrigo: burbuja y chat en su celular, con el teclado abierto y una nota de voz real

Criterio de éxito: agendar por voz en 3 toques desde cualquier pantalla con barra. `npm run verificar` pasa, y `revisor` y `revisor-ux` devuelven APROBADO.

## Cierre

Lo completa `/cerrar-fase`.

- Hipótesis:
- Qué hizo el usuario que no esperábamos:
- Decisión: {{seguir | cambiar | parar}}
- Entra en la próxima fase:

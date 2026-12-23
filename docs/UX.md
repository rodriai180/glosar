# Contrato de usabilidad

Regla general: la médica usa la app con una mano, apurada y sin leer instrucciones. No está acostumbrada a la tecnología: ante la duda, menos opciones y menos toques. Una médica que nunca la vio tiene que poder usarla sin ayuda.

## Contexto de uso

- Dónde y cuándo: en la consulta, con el paciente adelante (una VGI dura más de 30 minutos). Lo demás: Por definir
- Dispositivo principal: celular (mobile first); Android con Chrome o iPhone con la PWA instalada
- Con qué app ya está cómoda: ChatGPT. Otras: Por definir. Copiar sus patrones de uso

## Tareas clave

Caminos a los que llega la fase 3. Se cuentan desde la pantalla inicial de cada tarea.

| Tarea | Pantalla inicial | Camino | Toques máx. |
|---|---|---|---|
| T1 | Pacientes | paciente > Nueva consulta > Grabar > Detener > Cerrar consulta > Confirmar y cerrar | 6 |
| T2 | Pacientes | paciente > Ficha > informe | 2 (desde el paciente, parte 13) |
| T2 | Pacientes | paciente > Evolución > fecha | 2 (desde el paciente, parte 25) |
| T3 | Pacientes | Agenda (ver a quién atiende hoy) | 1 |
| T3 | Pacientes | Asistente > Grabar > Detener (agendar por voz) | 3 |

## Pantallas

| Pantalla | Ruta |
|---|---|
| Ingresar | /login |
| Sin acceso | /sin-acceso |
| Desbloquear (frase, recuperar) | /desbloquear |
| Pacientes (inicio, buscador) | / |
| Nuevo paciente | /pacientes/nuevo |
| Paciente: Consultas, Chat, Ficha y Evolución (pestañas) | /pacientes/:id |
| Nueva consulta (abre la consulta sin formulario; si hay una abierta de hoy, ofrece continuarla) | /pacientes/:id/consultas/nueva |
| Consulta (abierta: Grabar fijo abajo, Cambiar datos y Más opciones con en vivo, adjuntos, sugerencias, faltantes y pendientes; cerrada: informe y notas posteriores) | /pacientes/:id/consultas/:id |
| Cerrar consulta (el informe se genera solo al entrar y se lee como borrador; se toca una sección para corregirla; "Confirmar y cerrar" fijo abajo; cerrada: informe, Compartir PDF y Volver al paciente) | /pacientes/:id/consultas/:id/cerrar |
| Asistente (Grabar como en la consulta y tres ejemplos para tocar) | /asistente |
| Agenda (abre en hoy; "Abrir consulta" en cada cita, destacada solo en la cita en curso o la próxima; Mover y Cancelar en segundo plano; "Nueva cita" arriba, junto al título; un día vacío ofrece agendar) | /agenda |
| Plantillas, nueva, editar | /plantillas, /plantillas/nueva, /plantillas/:id |
| Guías clínicas (la lista; "Cargar una guía" plegado) | /guias |
| Importar paciente | /importar |
| Registro de accesos (agrupado por día) | /registro |
| Configuración (frase secreta) | /configuracion |
| Prueba de IA (temporal, se quita al publicar) | /prueba-ia |

## Navegación

- Celular: barra inferior con 3 destinos: Pacientes, Agenda y Asistente. El Menú (tres rayitas con su texto) va fijo arriba a la izquierda. Tiene Importar paciente, Plantillas, Guías, Configuración, Registro de accesos, uso de IA y Cerrar sesión
- Escritorio: los mismos destinos en una barra superior, alineados a la izquierda y sin íconos (son del celular), y el Menú siempre a la vista en una barra lateral fija a la izquierda, sin botón
- La barra (src/app/shared/navegacion.ts) aparece solo con sesión, acceso y clave abierta. Se oculta en la consulta abierta y al cerrarla, y en el celular los destinos de abajo se esconden mientras se escribe en un campo
- Menú en el celular: panel desde la izquierda con filas grandes; lo cierran tocar afuera, Escape, el botón atrás y elegir una fila
- Volver: un solo componente (src/app/shared/volver.ts), arriba, con flecha y texto, en las pantallas internas (paciente, consulta, cierre, plantilla). Los destinos de la barra y del Menú no lo llevan
- El uso de IA está en el Menú y aparece en pantalla solo como aviso, desde el 80 % (R13)
- Acción principal: un solo botón destacado por pantalla, al alcance del pulgar
- La pantalla de inicio es la tarea más frecuente, no un menú de links
- Volver siempre funciona y no pierde lo cargado

Sin encabezado: Cerrar sesión está en el Menú y, para salir sin entrar, en Sin acceso y Desbloquear.

## Medidas (las controla `npm run ux`)

- Se diseña a 360 px y después se amplía. Nada se sale de ancho. En escritorio el contenido usa todo el ancho, menos Login, Desbloquear y Sin acceso
- Zona táctil de 44 x 44 px como mínimo
- Campos de texto de 16 px o más (con menos, Safari en iOS hace zoom)
- Sin problemas de accesibilidad graves ni críticos (axe)
- Sin errores en consola
- Con la letra del sistema al 130 % nada se sale, se corta ni queda tapado (celular)
- Sin conexión: la franja lo avisa, no borra lo que ya se veía y no tapa "Volver"
- Las tareas clave no pasan los toques de la tabla de arriba (e2e/tareas.spec.ts, a 360 px)

## Criterios (los mira `revisor-ux` en las capturas)

- En 5 segundos se entiende qué es la pantalla y qué hacer
- Estados resueltos: cargando, vacío (con la acción para empezar), error (con salida), sin conexión, éxito
- Sin conexión: una sola franja fija arriba, igual en todas las pantallas (src/app/shared/sin-conexion.ts). Si una pantalla no pudo leer sus datos, dice qué no cargó y ofrece Reintentar (src/app/shared/no-cargo.ts). Lo mismo si la app se abre sin señal; al volver la señal, sigue sola. Una lista vacía sin conexión no dice "no hay": dice que se ve cuando vuelva la señal
- Salir de una plantilla con cambios sin guardar lo pregunta antes
- Todo toque responde al instante, aunque el resultado tarde
- Deshacer antes que preguntar "¿está seguro?". Confirmar solo lo irreversible
- Textos en palabras de la médica, sin términos técnicos ni errores técnicos visibles
- Valores por defecto en lugar de campos vacíos. No pedir lo que ya se sabe
- Lo que genera la IA se ve como borrador hasta que la médica lo confirma

## Diseño

- Colores (provisorios, en src/styles.scss): primario #0e7c86, fondo #f7fafa, texto #0f2a33, error #b42318; además acento #2bb3a3, secundario #0b5d66, texto de apoyo #5b6b73, aviso #b54708. Paleta definitiva: Por definir
- Tipografía: la del sistema (system-ui) · Espaciado: Por definir (el método propone múltiplos de 8 px)
- Componentes: propios, con las clases globales de src/styles.scss (`.pagina`, `.boton`, `.boton-secundario`, `.formulario`, `.lista`, `.encabezado`, `.plegable`). Sin Angular Material
- Ícono: hoy el de Angular; propio, Por definir
- Referencias: Por definir

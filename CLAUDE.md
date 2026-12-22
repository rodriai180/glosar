# CLAUDE.md

@AGENTS.md

Antes de cualquier tarea, leer `docs/plan/ESTADO.md`: dice qué fase está activa. Leer solo el plan de esa fase, no los cerrados.

Skills del método: `/planificar-fase`, `/hacer-parte`, `/cerrar-fase`, `/pasar-a-mobile`.
Loop de una fase: `npm run fase -- docs/plan/PLAN_FASE-<n>.md`.

## Comandos

```bash
npm run emulators   # Emulator Suite; UI en http://127.0.0.1:4000
npm run seed        # en otra terminal: borra y carga datos de prueba (con los emuladores corriendo)
npm start           # ng serve en http://localhost:4200, conectado a los emuladores
npm test            # unidad (Vitest); excluye *.emu.spec.ts
npm run test:emu    # integración (*.emu.spec.ts); levanta sus propios emuladores
npm run ux          # Playwright: medidas de UX.md en todas las pantallas, con emuladores y seed propios
npm run verificar   # todo lo anterior que corresponde a "Terminado"; detalle en .verificar/
npm run build       # producción en dist/glosar/browser
```

Un archivo: `ng test --include src/app/pacientes/busqueda.spec.ts`. Un `*.emu.spec.ts` (comparten estado, de a uno):
`firebase emulators:exec --project demo-glosar --only auth,firestore "ng test --configuration emuladores --include <archivo>"`

Requiere Node 24+ y Java 25+. En los emuladores el login de Google muestra una cuenta simulada: medica@glosar.test (frase de prueba en scripts/AGENTS.md). El service worker solo funciona en el build de producción: probar la instalación sirviendo dist/glosar/browser, no con `ng serve`.

## Lo que no se ve leyendo un solo archivo

- **Modelo de datos:** docs/MODELO_DATOS.md, src/app/shared/modelo.ts y firestore.rules van juntos. Todo `pacientes/{id}` tiene `ownerId`; lo que cuelga de un paciente hereda el acceso porque las reglas leen al paciente. Las colecciones de primer nivel (plantillas, citas, usoIa, registro, claves, guias) llevan su propio `ownerId`.
- **Acceso:** iniciar sesión con Google no alcanza; sin `medicos/{email}` las reglas niegan todo y la app muestra "Sin acceso".
- **Consulta cerrada:** el cierre es de una sola vía y lo aplica firestore.rules; después solo entran notas posteriores (`posterior: true`).
- **IA:** `IaService` (src/app/ia/ia.service.ts) controla el límite diario con `UsoIaService` (se reinicia a la medianoche del Pacífico, como la cuota de Gemini) antes de llamar, y traduce los errores a `MENSAJE_AGOTADO`, `MENSAJE_POR_MINUTO` o `MENSAJE_ERROR`. El modelo es la constante `MODELO`. Los tests reemplazan el token `MODELO_IA`.
- **Pantallas en tiempo real:** leen Firestore con listeners (`rxResource` con `stream`), así un cambio, también uno del asistente, se ve sin recargar.
- **Registro de accesos:** `RegistroService.guardar` escribe el cambio y su entrada en el mismo lote; firestore.rules no deja editar ni borrar `registro/`.
- **Cifrado:** solo PacientesService cifra y descifra (por eso orden y búsqueda corren en el cliente). La clave está en ClaveService, envuelta en `claves/{uid}` con la frase y con el código de recuperación; se olvida al salir, recargar o tras 30 minutos sin uso, y el guard `conClave` manda a /desbloquear. Provisorio: sin frase creada, la clave se envuelve con `FRASE_PROVISORIA` y se abre sola (ver DEUDA_TECNICA.md). El texto clínico va sin cifrar pero seudonimizado, para poder mandarlo a la IA.
- **Google Calendar:** las citas no guardan el nombre; sale de la lista de pacientes ya descifrada.
- **Usabilidad:** cada pantalla nueva se agrega a RUTAS en e2e/ux.spec.ts.

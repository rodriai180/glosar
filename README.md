# Glosar

Asistente médico con IA: la médica documenta sus consultas hablando y la IA genera los informes. Ver AGENTS.md y docs/PLAN.md.

## Requisitos

- Node 24 o superior (lo piden Firebase y Capacitor)
- Java 25 o superior (emulador de Firestore; firebase-tools deja de soportar versiones anteriores)

## Uso

```bash
npm install
npm run emulators  # emuladores de Firebase, UI en http://127.0.0.1:4000
npm run seed       # en otra terminal: borra y carga datos de prueba
npm start          # desarrollo en http://localhost:4200, conectado a los emuladores
npm test           # tests unitarios
npm run test:emu   # tests de integración (levanta sus propios emuladores)
npm run build      # build de producción en dist/glosar/browser
```

En los emuladores, el login de Google muestra una ventana simulada: elegí la cuenta de prueba medica@glosar.test, o una de las cuentas listadas en scripts/medicos.local.json (ver scripts/AGENTS.md). Los datos de los emuladores se guardan en .emulator-data al cerrarlos con Ctrl+C.

El service worker solo se activa en el build de producción. Para probar la instalación como app, servir dist/glosar/browser (por ejemplo con `npx http-server dist/glosar/browser`) y abrirlo en Chrome.

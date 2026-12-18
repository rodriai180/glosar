# Glosar

Asistente médico con IA: la médica documenta sus consultas hablando y la IA genera los informes. Ver AGENTS.md y docs/PLAN.md.

## Requisitos

- Node 24 o superior (lo piden Firebase y Capacitor)

## Uso

```bash
npm install
npm start        # desarrollo en http://localhost:4200
npm test         # tests unitarios
npm run build    # build de producción en dist/glosar/browser
```

El service worker solo se activa en el build de producción. Para probar la instalación como app, servir dist/glosar/browser (por ejemplo con `npx http-server dist/glosar/browser`) y abrirlo en Chrome.

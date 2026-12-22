---
name: hacer-parte
description: Implementa una parte de un plan de punta a punta, con tests, revisores y commit.
argument-hint: "[plan] [número de parte]"
disable-model-invocation: true
---

Plan y parte: $ARGUMENTS

Hacé esa parte y ninguna otra.

1. Leé docs/plan/ESTADO.md, solo esa parte del plan (buscá su título) y, si toca pantallas, docs/UX.md. De DOMINIO.md, las reglas que nombra la parte. Nada de planes cerrados. Si existe docs/plan/FRENO.md con una RESPUESTA, aplicala, anotala en "Decisiones tomadas" de ESTADO.md y borrá el archivo. Mirá `git log -5` y `git status`: puede haber trabajo de una vuelta anterior. Continualo.
2. Implementá con sus tests. Si hay pantallas nuevas, agregá sus rutas a e2e/ux.spec.ts.
3. Mientras desarrollás, corré solo el paso que toca (`npm run verificar -- tests`). Al final, `npm run verificar` completo hasta que pase. No aflojes un test ni un límite para que pase.
4. Llamá al subagente `revisor`. Si la parte toca pantallas, también a `revisor-ux`.
5. CORREGIR: arreglá y volvé al paso 3. En la segunda revisión pasale los bloqueantes anteriores, para que mire solo eso y lo que cambió. Máximo 3 vueltas; después, frená.
6. CONSULTAR, o algo de "Frenar y consultar" en AGENTS.md: frená como indica AGENTS.md, "Cómo frenar".
7. APROBADO: marcá las casillas, copiá las `(humano)` a "Pruebas humanas pendientes" de ESTADO.md sin marcarlas, y hacé commit con qué se hizo y qué quedó pendiente.

Buscá antes de abrir archivos enteros y no pegues salidas largas en la conversación.

Nunca publiques ni toques producción.

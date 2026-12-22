---
name: planificar-fase
description: Escribe el plan de la próxima fase a partir de lo aprendido en la anterior. Usar al empezar una fase nueva.
argument-hint: "[número de fase]"
disable-model-invocation: true
---

Planificá la fase $ARGUMENTS. No escribas código.

0. Si docs/plan/PLAN_FASE-$ARGUMENTS.md ya existe (vino del chat), no lo rehagas: comparalo con el código, marcá lo que no cierra y pasá al paso 6.
1. Leé docs/PRODUCTO.md, docs/DOMINIO.md, docs/UX.md, docs/plan/ESTADO.md, docs/DEUDA_TECNICA.md y la sección "Cierre" del plan anterior.
2. Si el Cierre está vacío o hay más de 5 pruebas humanas pendientes, frená y decilo. Sin aprendizaje no hay fase nueva.
3. Preguntale al usuario solo lo que esos archivos no responden. Máximo 4 preguntas, con tu recomendación.
4. Escribí docs/plan/PLAN_FASE-$ARGUMENTS.md con el formato de PLAN_FASE-N.md:
   - 8 partes como máximo. Si no entra, dejá afuera lo que menos aporta a la hipótesis.
   - Cada parte es algo que el usuario puede hacer al terminarla y entra en una sesión.
   - Cada criterio de éxito se comprueba con un comando o un hecho observable.
   - Si hay pantallas nuevas, la primera parte es su esqueleto navegable, `[con el usuario]`.
5. Actualizá UX.md si hay tareas o pantallas nuevas, y DOMINIO.md si hay conceptos o reglas nuevas.
6. Mostrá un resumen de una línea por parte y pedí aprobación. Recién con el sí, actualizá ESTADO.md y hacé commit.

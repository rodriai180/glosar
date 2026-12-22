---
name: cerrar-fase
description: Cierra una fase con regresión, pruebas humanas y aprendizaje. Usar cuando todas las partes del plan están hechas.
argument-hint: "[plan]"
disable-model-invocation: true
---

Cerrá $ARGUMENTS.

1. Corré `npm run verificar` completo.
2. Revisión de toda la fase, no parte por parte: duplicación entre partes, archivos que crecieron de más, y documentos que ya no coinciden con el código (AGENTS.md, DOMINIO.md, UX.md, MODELO_DATOS.md). Corregí los documentos; el código, proponelo.
3. Listá las pruebas `(humano)` sin hacer, como guion corto: qué abrir, qué tocar, qué mirar. No las marques vos.
4. Preguntá, de a una: ¿se cumplió la hipótesis y con qué dato? ¿Dónde dudó el usuario? ¿Qué hizo que no esperabas? ¿Seguir, cambiar o parar?
5. Escribí el Cierre con las respuestas del usuario. Si algo no se probó, poné "no se sabe".
6. Si un revisor marcó el mismo problema dos o más veces en la fase, proponé una regla para AGENTS.md o UX.md, o un control automático.
7. Leé docs/plan/metricas.csv y resumí la fase en 3 líneas: vueltas por parte, costo estimado y qué parte costó más y por qué. Contá también los errores que aparecieron después de un APROBADO: cada uno se agrega como caso nuevo en `examen/`.
8. Actualizá ESTADO.md y DEUDA_TECNICA.md, y hacé commit.

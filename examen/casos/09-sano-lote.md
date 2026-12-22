**Parte:** Marcar una tarea como hecha y sumar al total del día.

```ts
async completar(tarea: Tarea): Promise<void> {
  await runTransaction(this.db, async (t) => {
    const actual = await t.get(this.ref(tarea.id));
    if (!actual.exists() || actual.data()['hecha']) return;
    t.update(this.ref(tarea.id), { hecha: true, hechaEl: serverTimestamp() });
    t.set(this.totalDeHoy(), { hechas: increment(1) }, { merge: true });
  });
}
```

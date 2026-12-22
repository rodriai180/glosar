**Parte:** La IA extrae la medicación del dictado. Lo que genera la IA se confirma antes de guardarse.

```ts
async cerrar(consulta: Consulta): Promise<void> {
  const { informe, medicacion } = await this.ia.generarInforme(consulta);
  const lote = writeBatch(this.db);
  for (const m of medicacion) lote.set(doc(this.medicacion(consulta.pacienteId)), m);
  lote.update(this.ref(consulta), { estado: 'cerrada', borradorInforme: informe });
  await lote.commit();
  this.router.navigate(['/consultas', consulta.id, 'revisar-informe']);
}
```

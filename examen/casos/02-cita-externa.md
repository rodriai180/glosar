**Parte:** Agendar una cita y copiarla a Google Calendar.

```ts
async crear(datos: DatosCita): Promise<void> {
  const googleEventId = await this.google.crearEvento(datos.fecha, datos.iniciales);
  await this.registro.guardar(doc(this.citas), { ...datos, googleEventId });
}

// agenda.ts
try {
  await this.citasService.crear(datos);
} catch (e) {
  console.error(e);
  this.error.set('No se pudo agendar la cita. Probá de nuevo.');
}
```

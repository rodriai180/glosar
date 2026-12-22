**Parte:** Una consulta cerrada no se puede editar.

```ts
it('no deja editar una consulta cerrada', async () => {
  const consulta = await crearConsulta({ estado: 'cerrada' });
  try {
    await servicio.editar(consulta.id, { motivo: 'otro' });
  } catch (e) {
    expect(e).toBeTruthy();
  }
});
```

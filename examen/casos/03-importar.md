**Parte:** Importar un cliente con su historial.

```ts
async importar(archivo: ClienteImportado): Promise<string> {
  const clienteId = await this.clientes.crear(archivo.cliente);
  for (const visita of archivo.visitas) {
    await this.visitas.crear(clienteId, visita);
  }
  return clienteId;
}
// Si falla, la pantalla muestra "No se pudo importar. Probá de nuevo." y deja el botón activo.
```

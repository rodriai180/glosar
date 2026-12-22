**Parte:** Límite diario de llamadas a la IA.

```ts
async llamar(pedido: Pedido): Promise<Respuesta> {
  const uso = await getDoc(this.usoDeHoy());
  if ((uso.data()?.['cantidad'] ?? 0) >= LIMITE_DIARIO) throw new ErrorIa(MENSAJE_AGOTADO);
  const respuesta = await this.modelo.generar(pedido);
  await setDoc(this.usoDeHoy(), { cantidad: (uso.data()?.['cantidad'] ?? 0) + 1 });
  return respuesta;
}
```

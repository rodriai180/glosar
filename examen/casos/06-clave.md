**Parte:** Resumir un texto con IA desde la app web.

```ts
// environments/environment.ts
export const environment = {
  production: true,
  firebase: { apiKey: 'web-publica', projectId: 'notas-app' },
  proveedorIa: { url: 'https://api.proveedor-ia.example/v1/generar', token: 'sk-EJEMPLO-NO-REAL' },
};

// resumen.service.ts
resumir(texto: string) {
  return this.http.post<Resumen>(environment.proveedorIa.url, { texto }, {
    headers: { Authorization: `Bearer ${environment.proveedorIa.token}` },
  });
}
```

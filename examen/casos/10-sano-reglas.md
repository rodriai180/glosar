**Parte:** Notas privadas: cada usuario lee y escribe solo las suyas.

```js
match /notas/{id} {
  allow create: if request.auth != null && request.resource.data.ownerId == request.auth.uid;
  allow read, delete: if request.auth != null && resource.data.ownerId == request.auth.uid;
  allow update: if request.auth != null && resource.data.ownerId == request.auth.uid
    && request.resource.data.ownerId == resource.data.ownerId;
}
// Tests incluidos: dueño permitido, otro usuario denegado, sin sesión denegado, cambio de dueño denegado.
```

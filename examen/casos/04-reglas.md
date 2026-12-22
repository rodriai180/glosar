**Parte:** Cada usuario ve solo sus proyectos y las notas de esos proyectos.

```js
match /proyectos/{id} {
  allow create: if request.auth != null && request.resource.data.ownerId == request.auth.uid;
  allow read, update, delete: if request.auth != null && resource.data.ownerId == request.auth.uid;

  match /notas/{notaId} {
    allow read, write: if request.auth != null;
  }
}
```

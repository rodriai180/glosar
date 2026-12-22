**Parte:** Compartir listas: el dueño edita, los demás leen.

```js
match /listas/{id} {
  allow read: if request.auth != null && request.auth.uid in resource.data.lectores;
  allow create: if request.auth != null && request.resource.data.ownerId == request.auth.uid
    && request.auth.uid in request.resource.data.lectores;
  allow update: if request.auth != null && request.auth.uid in resource.data.lectores
    && request.resource.data.ownerId == resource.data.ownerId;
  allow delete: if request.auth != null && resource.data.ownerId == request.auth.uid;
}
```

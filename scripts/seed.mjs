// Borra los datos de los emuladores y carga datos de prueba. Requiere los emuladores corriendo (npm run emulators).
// Las variables de entorno apuntan el Admin SDK a los emuladores, así nunca escribe en producción.
import { existsSync, readFileSync } from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default;
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';

await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });

initializeApp({ projectId });

// Médicas habilitadas: la de prueba y las de scripts/medicos.local.json (no se sube a git: [{ "email", "nombre" }])
const local = 'scripts/medicos.local.json';
const medicos = [{ email: 'medica@glosar.test', nombre: 'Dra. Prueba' }, ...(existsSync(local) ? JSON.parse(readFileSync(local, 'utf8')) : [])];

// Cada una con su cuenta de Google simulada (aparece en la ventana de login del emulador) y su documento en medicos/{email}
const { errors } = await getAuth().importUsers(
  medicos.map(({ email, nombre }) => {
    const datos = { email, displayName: nombre };
    return { uid: `google-${email}`, ...datos, emailVerified: true, providerData: [{ uid: email, providerId: 'google.com', ...datos }] };
  }),
);
if (errors.length) throw errors[0].error;
for (const { email, nombre } of medicos) {
  await getFirestore().doc(`medicos/${email}`).set({ nombre, email, plantillaPredeterminadaId: null });
}

console.log(`Datos de prueba cargados en los emuladores (proyecto ${projectId})`);

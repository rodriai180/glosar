// Borra los datos de los emuladores y carga datos de prueba. Requiere los emuladores corriendo (npm run emulators).
// Las variables de entorno apuntan el Admin SDK a los emuladores, así nunca escribe en producción.
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const projectId = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default;
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';

await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });

initializeApp({ projectId });

// Cuenta de Google de prueba: aparece en la ventana de login del emulador
const medica = { email: 'medica@glosar.test', displayName: 'Dra. Prueba' };
const { errors } = await getAuth().importUsers([
  { uid: 'medica-prueba', ...medica, emailVerified: true, providerData: [{ uid: 'google-medica', providerId: 'google.com', ...medica }] },
]);
if (errors.length) throw errors[0].error;

console.log(`Datos de prueba cargados en los emuladores (proyecto ${projectId})`);

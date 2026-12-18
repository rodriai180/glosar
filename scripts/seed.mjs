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
const db = getFirestore();
for (const { email, nombre } of medicos) {
  await db.doc(`medicos/${email}`).set({ nombre, email, plantillaPredeterminadaId: null });
  await cargarPacientes(`google-${email}`);
}

console.log(`Datos de prueba cargados en los emuladores (proyecto ${projectId})`);

// Pacientes inventados de una médica, con consultas abiertas y cerradas
async function cargarPacientes(ownerId) {
  const haceDias = (dias, hora = 10) => {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - dias);
    fecha.setHours(hora, 0, 0, 0);
    return fecha;
  };
  const pacientes = [
    {
      datos: { nombre: 'María López', documento: '1.234.567-8', fechaNacimiento: '1980-05-10', telefono: '099 111 222' },
      chat: ['Alérgica a la penicilina.'],
      consultas: [
        {
          fecha: haceDias(28),
          tipo: 'Control',
          motivo: 'Control de presión arterial',
          cerrada: true,
          mensajes: ['Refiere cefaleas ocasionales por la tarde.', 'PA 130/85. Se indica control en un mes.'],
          informe: 'Motivo de consulta: Control de presión arterial.\nEnfermedad actual: Cefaleas ocasionales por la tarde.\nExamen físico: PA 130/85.\nIndicaciones: Control en un mes.',
          posteriores: ['Llamó para avisar que la cefalea mejoró.'],
        },
        { fecha: haceDias(0, 9), tipo: 'Primera vez', motivo: 'Dolor lumbar', cerrada: false, mensajes: ['Dolor lumbar de una semana, sin irradiación.'] },
      ],
    },
    {
      datos: { nombre: 'Juan Pérez', documento: '4.567.890-1', fechaNacimiento: '1975-02-03', telefono: null },
      chat: [],
      consultas: [
        {
          fecha: haceDias(60),
          tipo: 'Primera vez',
          motivo: 'Chequeo general',
          cerrada: true,
          mensajes: ['Sin antecedentes relevantes.'],
          informe: 'Motivo de consulta: Chequeo general.\nAntecedentes relevantes: Sin antecedentes relevantes.',
        },
      ],
    },
    { datos: { nombre: 'José Martínez', documento: '3.210.987-6', fechaNacimiento: null, telefono: null }, chat: [], consultas: [] },
  ];

  for (const { datos, chat, consultas } of pacientes) {
    const paciente = await db.collection('pacientes').add({ ...datos, ownerId, creado: haceDias(90) });
    for (const texto of chat) {
      await paciente.collection('mensajes').add({ autor: 'medica', texto, creado: haceDias(90) });
    }
    // Las cerradas tienen su informe confirmado, como las que cierra la médica (parte 12)
    for (const { fecha, tipo, motivo, cerrada, mensajes, posteriores = [], informe } of consultas) {
      const cierre = cerrada ? new Date(fecha.getTime() + 30 * 60000) : null;
      const consulta = await paciente.collection('consultas').add({
        fecha,
        tipo,
        motivo,
        estado: cerrada ? 'cerrada' : 'abierta',
        cerrada: cierre,
        informe: cerrada ? { texto: informe, plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado: cierre } : null,
        creado: fecha,
      });
      for (const [i, texto] of mensajes.entries()) {
        await consulta.collection('mensajes').add({ autor: 'medica', origen: 'texto', texto, posterior: false, creado: new Date(fecha.getTime() + i * 60000) });
      }
      for (const texto of posteriores) {
        await consulta.collection('mensajes').add({ autor: 'medica', origen: 'texto', texto, posterior: true, creado: new Date(cierre.getTime() + 86400000) });
      }
    }
  }
}

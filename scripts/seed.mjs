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
// Frase y código de recuperación de prueba, iguales para todas las médicas de los emuladores (ver scripts/AGENTS.md).
// Sin opciones, la frase es la provisoria de la app (FRASE_PROVISORIA e ITERACIONES_PROVISORIA en
// src/app/cifrado/clave.service.ts) y se entra directo. Con --con-frase, como si la médica ya hubiera creado la suya
const conFrase = process.argv.includes('--con-frase');
const FRASE = conFrase ? 'frase de prueba de glosar' : 'glosar: frase provisoria, sin proteccion';
const CODIGO = 'PRUEBA-GLOSAR-2026';
const ITERACIONES = 600000;

for (const { email, nombre } of medicos) {
  const ownerId = `google-${email}`;
  await db.doc(`medicos/${email}`).set({ nombre, email, plantillaPredeterminadaId: null, plantillasPorTipo: {} });
  const clave = await crearClave(ownerId);
  await cargarPacientes(ownerId, clave);
  await cargarGuias(ownerId);
}

console.log(`Datos de prueba cargados en los emuladores (proyecto ${projectId})`);

function haceDias(dias, hora = 10) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  fecha.setHours(hora, 0, 0, 0);
  return fecha;
}

// AAAA-MM-DD en hora local
function dia(dias) {
  return haceDias(dias).toLocaleDateString('en-CA');
}

// Cifrado igual al de la app (docs/MODELO_DATOS.md, "Formato cifrado"): IV de 12 bytes + AES-GCM 256
async function cifrar(clave, datos) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return Buffer.concat([iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos))]);
}

// La clave de datos envuelta con una clave derivada del secreto (PBKDF2-SHA256)
async function envolver(secreto, claveCruda, iteraciones = ITERACIONES) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), 'PBKDF2', false, ['deriveKey']);
  const derivada = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  return { sal: Buffer.from(sal), iteraciones, claveEnvuelta: await cifrar(derivada, claveCruda) };
}

// Clave de datos aleatoria de la médica, envuelta con la frase y con el código de prueba
async function crearClave(ownerId) {
  const cruda = crypto.getRandomValues(new Uint8Array(32));
  const creado = haceDias(90);
  await db.doc(`claves/${ownerId}`).set({
    ownerId,
    frase: await envolver(FRASE, cruda, conFrase ? ITERACIONES : 1),
    // La app envuelve el código sin guiones ni espacios, en mayúsculas (normalizarCodigo en src/app/cifrado/cifrado.ts)
    recuperacion: await envolver(CODIGO.replace(/[^0-9A-Z]/g, ''), cruda),
    creado,
    actualizado: creado,
  });
  return crypto.subtle.importKey('raw', cruda, 'AES-GCM', false, ['encrypt']);
}

// PDF mínimo de una página, con un hemograma inventado
function pdfDePrueba() {
  const texto = 'BT /F1 12 Tf 72 720 Td (Hemograma ficticio - Hb 13,2 g/dL - Leucocitos 6.800/mm3) Tj ET';
  return new TextEncoder().encode(
    `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${texto.length} >> stream
${texto}
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
trailer << /Root 1 0 R >>
%%EOF
`,
  );
}

// Guías clínicas inventadas: una reciente y una vieja sobre el mismo tema, para probar la selección por año (parte 29)
async function cargarGuias(ownerId) {
  const guias = [
    { nombre: 'Guía ficticia de hipertensión arterial', anio: 2026, fragmentos: ['Objetivo de presión: texto ficticio de prueba.', 'Seguimiento: texto ficticio de prueba.'] },
    { nombre: 'Guía ficticia de hipertensión arterial', anio: 2019, fragmentos: ['Objetivo de presión: versión anterior, texto ficticio.'] },
  ];
  for (const { nombre, anio, fragmentos } of guias) {
    const guia = await db.collection('guias').add({
      ownerId,
      nombre,
      sociedad: 'Sociedad Ficticia de Prueba',
      anio,
      especialidad: 'Medicina interna',
      fragmentos: fragmentos.length,
      creado: haceDias(30),
    });
    for (const [orden, texto] of fragmentos.entries()) {
      await guia.collection('fragmentos').doc(String(orden)).set({ orden, seccion: texto.split(':')[0], texto });
    }
  }
}

// Pacientes inventados de una médica, con consultas abiertas y cerradas.
// María tiene además medicación, paraclínica (con una anulación), un pendiente y un adjunto cifrado
async function cargarPacientes(ownerId, clave) {
  const pacientes = [
    {
      datos: { nombre: 'María López', documento: '1.234.567-8', fechaNacimiento: '1980-05-10', telefono: '099 111 222', email: 'maria.lopez@ejemplo.test', direccion: 'Av. Ficticia 1234' },
      chat: ['Alérgica a la penicilina.'],
      consultas: [
        {
          fecha: haceDias(28),
          tipo: 'Control',
          motivo: 'Control de presión arterial',
          cerrada: true,
          // El texto clínico se guarda seudonimizado (parte 23): [PACIENTE] se ve en la app con el nombre real
          mensajes: ['[PACIENTE] refiere cefaleas ocasionales por la tarde.', 'PA 130/85. Se indica control en un mes.'],
          informe: 'Motivo de consulta: Control de presión arterial.\nEnfermedad actual: Cefaleas ocasionales por la tarde.\nExamen físico: PA 130/85.\nIndicaciones: Control en un mes.',
          posteriores: ['Llamó para avisar que la cefalea mejoró.'],
          medicacion: [
            { tipo: 'inicio', farmaco: 'Enalapril', dosis: '10 mg al día', fecha: dia(28), motivo: 'Presión arterial elevada' },
            { tipo: 'cambio', farmaco: 'Fexofenadina', dosis: '180 mg al día', farmacoAnterior: 'Loratadina', dosisAnterior: '10 mg al día', fecha: dia(28), motivo: 'Somnolencia' },
            { tipo: 'suspension', farmaco: 'Omeprazol', dosis: null, fecha: dia(28), motivo: 'Sin síntomas digestivos' },
          ],
          paraclinica: [
            { estudio: 'HbA1c', valor: 7.4, unidad: '%', fecha: dia(180) },
            { estudio: 'HbA1c', valor: 7.1, unidad: '%', fecha: dia(95) },
            { estudio: 'HbA1c', valor: 6.8, unidad: '%', fecha: dia(35) },
            { estudio: 'Creatinina', valor: 0.9, unidad: 'mg/dL', fecha: dia(35) },
            { estudio: 'HbA1c', valor: 68, unidad: '%', fecha: dia(35), anulado: true },
          ],
          pendientes: ['Preguntar si siguen las cefaleas por la tarde.'],
        },
        {
          fecha: haceDias(0, 9),
          tipo: 'Primera vez',
          motivo: 'Dolor lumbar',
          cerrada: false,
          mensajes: ['Dolor lumbar de una semana, sin irradiación.'],
          adjunto: { titulo: 'Hemograma', fechaEstudio: dia(3), mime: 'application/pdf', tipo: 'pdf', contenido: pdfDePrueba() },
        },
      ],
    },
    {
      datos: { nombre: 'Juan Pérez', documento: '4.567.890-1', fechaNacimiento: '1975-02-03', telefono: null, email: null, direccion: null },
      chat: [],
      citaHoy: 15,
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
    { datos: { nombre: 'José Martínez', documento: '3.210.987-6', fechaNacimiento: null, telefono: null, email: null, direccion: null }, chat: [], consultas: [], citaHoy: 16 },
  ];

  for (const { datos, chat, consultas, citaHoy } of pacientes) {
    // Lo que identifica al paciente, cifrado con la clave de la médica (como lo guarda la app)
    const cifrados = await cifrar(clave, new TextEncoder().encode(JSON.stringify(datos)));
    const paciente = await db.collection('pacientes').add({ ownerId, datos: cifrados, creado: haceDias(90) });
    for (const texto of chat) {
      await paciente.collection('mensajes').add({ autor: 'medica', texto, creado: haceDias(90) });
    }
    // Una cita de hoy a esa hora, para ver la agenda con citas
    if (citaHoy) {
      await db.collection('citas').add({ ownerId, pacienteId: paciente.id, inicio: haceDias(0, citaHoy), duracionMinutos: 30, consultaId: null, googleEventId: null });
    }
    // Las cerradas tienen su informe confirmado, como las que cierra la médica (parte 12)
    for (const { fecha, tipo, motivo, cerrada, mensajes, posteriores = [], informe, medicacion = [], paraclinica = [], pendientes = [], adjunto } of consultas) {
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
      const delCierre = { consultaId: consulta.id, creado: cierre ?? fecha };
      for (const evento of medicacion) {
        await paciente.collection('medicacion').add({ farmacoAnterior: null, dosisAnterior: null, ...evento, ...delCierre });
      }
      for (const { anulado, ...resultado } of paraclinica) {
        const ref = await paciente.collection('paraclinica').add({ tipo: 'resultado', ...resultado, adjuntoId: null, ...delCierre });
        if (anulado) await paciente.collection('paraclinica').add({ tipo: 'anulacion', anulaId: ref.id, ...delCierre });
      }
      for (const texto of pendientes) {
        await paciente.collection('pendientes').add({ texto, autor: 'medica', consultaOrigenId: consulta.id, estado: 'pendiente', consultaCierreId: null, creado: cierre });
      }
      if (adjunto) {
        const { contenido, ...metadatos } = adjunto;
        const ref = await paciente.collection('adjuntos').add({ ...metadatos, consultaId: consulta.id, tamano: contenido.length, trozos: 1, creado: fecha });
        await ref.collection('trozos').doc('0').set({ datos: await cifrar(clave, contenido) });
      }
    }
  }
}

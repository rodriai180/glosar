import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

// Reglas de firestore.rules (las carga el emulador desde firebase.json). Ver docs/MODELO_DATOS.md
describe('Reglas de Firestore', () => {
  let env: RulesTestEnvironment;

  const medica = { uid: 'medica', email: 'medica@glosar.test' };
  const otra = { uid: 'otra', email: 'otra@glosar.test' };
  const intrusa = { uid: 'intrusa', email: 'intrusa@gmail.com' };

  const db = (u: { uid: string; email: string }, email_verified = true) =>
    env.authenticatedContext(u.uid, { email: u.email, email_verified }).firestore();
  const anonima = () => env.unauthenticatedContext().firestore();

  const paciente = (ownerId: string) => ({ ownerId, nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: null, telefono: null, creado: serverTimestamp() });
  const consulta = (estado: string) => ({ fecha: new Date(), tipo: 'Control', motivo: 'Dolor', estado, cerrada: null, informe: null, creado: serverTimestamp() });
  const mensaje = (posterior: boolean) => ({ autor: 'medica', origen: 'texto', texto: 'Nota', posterior, creado: serverTimestamp() });

  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-glosar', firestore: { host: '127.0.0.1', port: 8080 } });
  });

  // Datos de partida, cargados sin reglas: dos médicas habilitadas, un paciente de "medica" con una consulta abierta y una cerrada
  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (contexto) => {
      const f = contexto.firestore();
      await setDoc(doc(f, 'medicos', medica.email), { nombre: 'Dra. Prueba', email: medica.email, plantillaPredeterminadaId: null });
      await setDoc(doc(f, 'medicos', otra.email), { nombre: 'Dra. Otra', email: otra.email, plantillaPredeterminadaId: null });
      await setDoc(doc(f, 'pacientes/p1'), { ...paciente(medica.uid), creado: new Date() });
      await setDoc(doc(f, 'pacientes/p1/consultas/abierta'), { ...consulta('abierta'), creado: new Date() });
      await setDoc(doc(f, 'pacientes/p1/consultas/cerrada'), { ...consulta('cerrada'), creado: new Date() });
      await setDoc(doc(f, 'pacientes/p1/consultas/abierta/mensajes/m1'), { ...mensaje(false), creado: new Date() });
      await setDoc(doc(f, 'pacientes/p1/consultas/cerrada/mensajes/m1'), { ...mensaje(false), creado: new Date() });
      await setDoc(doc(f, 'registro/r1'), { ownerId: medica.uid, usuarioId: medica.uid, accion: 'ver', entidad: 'paciente', entidadId: 'p1', pacienteId: 'p1', fecha: new Date() });
    });
  });

  afterAll(() => env.cleanup());

  describe('acceso', () => {
    it('sin sesión no se puede leer ni escribir nada', async () => {
      await assertFails(getDoc(doc(anonima(), 'pacientes/p1')));
      await assertFails(addDoc(collection(anonima(), 'pacientes'), paciente('nadie')));
    });

    it('una cuenta no habilitada no puede leer ni crear pacientes', async () => {
      await assertFails(getDoc(doc(db(intrusa), 'pacientes/p1')));
      await assertFails(addDoc(collection(db(intrusa), 'pacientes'), paciente(intrusa.uid)));
    });

    it('un email no verificado no cuenta como médica habilitada', async () => {
      await assertFails(getDoc(doc(db(medica, false), 'pacientes/p1')));
    });

    it('cada médica lee solo su propio documento de medicos y solo cambia su plantilla predeterminada', async () => {
      await assertSucceeds(getDoc(doc(db(medica), 'medicos', medica.email)));
      await assertSucceeds(getDoc(doc(db(intrusa), 'medicos', intrusa.email)));
      await assertFails(getDoc(doc(db(medica), 'medicos', otra.email)));
      await assertSucceeds(updateDoc(doc(db(medica), 'medicos', medica.email), { plantillaPredeterminadaId: 'x' }));
      await assertFails(updateDoc(doc(db(medica), 'medicos', medica.email), { nombre: 'Otro' }));
      await assertFails(setDoc(doc(db(intrusa), 'medicos', intrusa.email), { nombre: 'Intrusa', email: intrusa.email }));
    });
  });

  describe('pacientes', () => {
    it('la dueña lee su paciente y lista los suyos; otra médica no', async () => {
      await assertSucceeds(getDoc(doc(db(medica), 'pacientes/p1')));
      await assertSucceeds(getDocs(query(collection(db(medica), 'pacientes'), where('ownerId', '==', medica.uid))));
      await assertFails(getDoc(doc(db(otra), 'pacientes/p1')));
      await assertFails(getDocs(collection(db(otra), 'pacientes')));
    });

    it('se crea solo con ownerId propio y hora del servidor', async () => {
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes'), paciente(medica.uid)));
      await assertFails(addDoc(collection(db(medica), 'pacientes'), paciente(otra.uid)));
      await assertFails(addDoc(collection(db(medica), 'pacientes'), { ...paciente(medica.uid), creado: new Date(2020, 0, 1) }));
    });

    it('la dueña lo edita sin cambiar el dueño; nadie lo borra', async () => {
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1'), { telefono: '099 123 456' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1'), { ownerId: otra.uid }));
      await assertFails(updateDoc(doc(db(otra), 'pacientes/p1'), { telefono: '1' }));
      await assertFails(deleteDoc(doc(db(medica), 'pacientes/p1')));
    });

    it('el chat general es de la dueña y no se edita', async () => {
      const m = { autor: 'medica', texto: 'Resumime este paciente', creado: serverTimestamp() };
      const ref = await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/mensajes'), m));
      await assertFails(addDoc(collection(db(otra), 'pacientes/p1/mensajes'), m));
      await assertFails(getDocs(collection(db(otra), 'pacientes/p1/mensajes')));
      await assertFails(updateDoc(doc(db(medica), ref.path), { texto: 'Otro' }));
    });
  });

  describe('consultas', () => {
    it('la dueña crea consultas; otra médica no las ve', async () => {
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/consultas'), consulta('abierta')));
      await assertFails(addDoc(collection(db(otra), 'pacientes/p1/consultas'), consulta('abierta')));
      await assertFails(getDoc(doc(db(otra), 'pacientes/p1/consultas/abierta')));
    });

    it('una consulta abierta se edita y se cierra; cerrada queda congelada y no se reabre', async () => {
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1/consultas/abierta'), { motivo: 'Control anual' }));
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1/consultas/abierta'), { estado: 'cerrada', cerrada: new Date() }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/consultas/abierta'), { motivo: 'Cambio' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/consultas/cerrada'), { estado: 'abierta' }));
      await assertFails(deleteDoc(doc(db(medica), 'pacientes/p1/consultas/abierta')));
    });

    it('en una consulta abierta se agregan, editan y borran mensajes, pero no notas posteriores', async () => {
      const mensajes = 'pacientes/p1/consultas/abierta/mensajes';
      await assertSucceeds(addDoc(collection(db(medica), mensajes), mensaje(false)));
      await assertFails(addDoc(collection(db(medica), mensajes), mensaje(true)));
      await assertSucceeds(updateDoc(doc(db(medica), `${mensajes}/m1`), { texto: 'Corregido' }));
      await assertSucceeds(deleteDoc(doc(db(medica), `${mensajes}/m1`)));
    });

    it('en una consulta cerrada solo se agregan notas posteriores', async () => {
      const mensajes = 'pacientes/p1/consultas/cerrada/mensajes';
      await assertSucceeds(addDoc(collection(db(medica), mensajes), mensaje(true)));
      await assertFails(addDoc(collection(db(medica), mensajes), mensaje(false)));
      await assertFails(updateDoc(doc(db(medica), `${mensajes}/m1`), { texto: 'Cambio' }));
      await assertFails(deleteDoc(doc(db(medica), `${mensajes}/m1`)));
    });
  });

  describe('plantillas y citas', () => {
    it('son de su dueña', async () => {
      const plantilla = await assertSucceeds(addDoc(collection(db(medica), 'plantillas'), { ownerId: medica.uid, nombre: 'Mía', contenido: 'Motivo', creado: serverTimestamp() }));
      await assertFails(getDoc(doc(db(otra), plantilla.path)));
      await assertSucceeds(deleteDoc(doc(db(medica), plantilla.path)));

      const cita = await assertSucceeds(addDoc(collection(db(medica), 'citas'), { ownerId: medica.uid, pacienteId: 'p1', pacienteNombre: 'Ana Pérez', inicio: new Date(), duracionMinutos: 30, consultaId: null, googleEventId: null }));
      await assertFails(updateDoc(doc(db(otra), cita.path), { duracionMinutos: 60 }));
      await assertFails(updateDoc(doc(db(medica), cita.path), { ownerId: otra.uid }));
      await assertSucceeds(deleteDoc(doc(db(medica), cita.path)));
    });
  });

  describe('uso de IA', () => {
    it('el contador del día se crea en 1 y solo sube de a 1', async () => {
      const ref = doc(db(medica), `usoIa/${medica.uid}_2026-12-18`);
      await assertFails(setDoc(ref, { ownerId: medica.uid, fecha: '2026-12-18', llamadas: 5 }));
      await assertSucceeds(setDoc(ref, { ownerId: medica.uid, fecha: '2026-12-18', llamadas: 1 }));
      await assertSucceeds(updateDoc(ref, { llamadas: 2 }));
      await assertFails(updateDoc(ref, { llamadas: 4 }));
      await assertFails(updateDoc(ref, { llamadas: 1 }));
      await assertFails(setDoc(doc(db(medica), `usoIa/${otra.uid}_2026-12-18`), { ownerId: medica.uid, fecha: '2026-12-18', llamadas: 1 }));
    });

    it('la médica lee su contador del día aunque todavía no exista, pero no el de otra', async () => {
      await assertSucceeds(getDoc(doc(db(medica), `usoIa/${medica.uid}_2026-12-19`)));
      await assertSucceeds(getDoc(doc(db(medica), `usoIa/${medica.uid}_2026-12-18`)));
      await assertFails(getDoc(doc(db(otra), `usoIa/${medica.uid}_2026-12-18`)));
      await assertFails(getDoc(doc(db(otra), `usoIa/${medica.uid}_2026-12-19`)));
    });
  });

  describe('registro de accesos', () => {
    it('solo se agregan entradas propias con hora del servidor; no se editan ni se borran', async () => {
      const entrada = { ownerId: medica.uid, usuarioId: medica.uid, accion: 'ver', entidad: 'paciente', entidadId: 'p1', pacienteId: 'p1', fecha: serverTimestamp() };
      await assertSucceeds(addDoc(collection(db(medica), 'registro'), entrada));
      await assertFails(addDoc(collection(db(medica), 'registro'), { ...entrada, usuarioId: otra.uid }));
      await assertFails(addDoc(collection(db(medica), 'registro'), { ...entrada, fecha: new Date(2020, 0, 1) }));
      await assertFails(updateDoc(doc(db(medica), 'registro/r1'), { accion: 'editar' }));
      await assertFails(deleteDoc(doc(db(medica), 'registro/r1')));
      await assertFails(getDoc(doc(db(otra), 'registro/r1')));
    });
  });
});

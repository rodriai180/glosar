import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, Bytes, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';

// Reglas de firestore.rules (las carga el emulador desde firebase.json). Ver docs/MODELO_DATOS.md
describe('Reglas de Firestore', () => {
  let env: RulesTestEnvironment;

  const medica = { uid: 'medica', email: 'medica@glosar.test' };
  const otra = { uid: 'otra', email: 'otra@glosar.test' };
  const intrusa = { uid: 'intrusa', email: 'intrusa@gmail.com' };

  const db = (u: { uid: string; email: string }, email_verified = true) =>
    env.authenticatedContext(u.uid, { email: u.email, email_verified }).firestore();
  const anonima = () => env.unauthenticatedContext().firestore();

  const bytes = (n: number) => Bytes.fromUint8Array(new Uint8Array(n));
  const paciente = (ownerId: string) => ({ ownerId, datos: bytes(80), creado: serverTimestamp() });
  const consulta = (estado: string) => ({ fecha: new Date(), tipo: 'Control', motivo: 'Dolor', estado, cerrada: null, informe: null, creado: serverTimestamp() });
  const mensaje = (posterior: boolean) => ({ autor: 'medica', origen: 'texto', texto: 'Nota', posterior, creado: serverTimestamp() });
  const evento = (consultaId: string) => ({
    tipo: 'inicio', farmaco: 'Enalapril', dosis: '10 mg al día', farmacoAnterior: null, dosisAnterior: null, fecha: '2026-12-01', motivo: null, consultaId, creado: serverTimestamp(),
  });
  const resultado = (consultaId: string) => ({ tipo: 'resultado', estudio: 'HbA1c', valor: 7.1, unidad: '%', fecha: '2026-11-20', consultaId, adjuntoId: null, creado: serverTimestamp() });
  const anulacion = (anulaId: string, consultaId = 'cerrada') => ({ tipo: 'anulacion', anulaId, consultaId, creado: serverTimestamp() });
  const adjunto = (consultaId: string) => ({ consultaId, tipo: 'foto', mime: 'image/jpeg', tamano: 1000, trozos: 1, titulo: 'Hemograma', fechaEstudio: '2026-11-20', creado: serverTimestamp() });
  const pendiente = () => ({ texto: 'Preguntar por caídas', autor: 'medica', consultaOrigenId: 'cerrada', estado: 'pendiente', consultaCierreId: null, creado: serverTimestamp() });
  const guia = (ownerId: string) => ({ ownerId, nombre: 'Guía ficticia', sociedad: 'SFMI', anio: 2026, especialidad: 'Medicina interna', fragmentos: 1, creado: serverTimestamp() });
  const envoltorio = () => ({ sal: bytes(16), iteraciones: 600000, claveEnvuelta: bytes(60) });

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
      const ahora = { creado: new Date() };
      await setDoc(doc(f, 'pacientes/p1/medicacion/e-cerrada'), { ...evento('cerrada'), ...ahora });
      await setDoc(doc(f, 'pacientes/p1/medicacion/e-abierta'), { ...evento('abierta'), ...ahora });
      await setDoc(doc(f, 'pacientes/p1/paraclinica/r-cerrada'), { ...resultado('cerrada'), ...ahora });
      await setDoc(doc(f, 'pacientes/p1/adjuntos/a-abierta'), { ...adjunto('abierta'), ...ahora });
      await setDoc(doc(f, 'pacientes/p1/adjuntos/a-abierta/trozos/0'), { datos: bytes(1000) });
      await setDoc(doc(f, 'pacientes/p1/adjuntos/a-cerrada'), { ...adjunto('cerrada'), ...ahora });
      await setDoc(doc(f, 'pacientes/p1/pendientes/pe1'), { ...pendiente(), ...ahora });
      await setDoc(doc(f, 'guias/g1'), { ...guia(medica.uid), ...ahora });
      await setDoc(doc(f, 'guias/g1/fragmentos/0'), { orden: 0, seccion: 'Introducción', texto: 'Texto ficticio' });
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
      await assertSucceeds(updateDoc(doc(db(medica), 'medicos', medica.email), { plantillasPorTipo: { 'Geriatría (VGI)': 'x' } }));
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

    it('lo que identifica al paciente se guarda solo cifrado, nunca en claro', async () => {
      await assertFails(addDoc(collection(db(medica), 'pacientes'), { ...paciente(medica.uid), nombre: 'Ana Pérez' }));
      await assertFails(addDoc(collection(db(medica), 'pacientes'), { ...paciente(medica.uid), datos: 'Ana Pérez' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1'), { documento: '1.234.567-8' }));
    });

    it('la dueña lo edita sin cambiar el dueño; nadie lo borra', async () => {
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1'), { datos: bytes(90) }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1'), { ownerId: otra.uid }));
      await assertFails(updateDoc(doc(db(otra), 'pacientes/p1'), { datos: bytes(90) }));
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

      const datosCita = { ownerId: medica.uid, pacienteId: 'p1', inicio: new Date(), duracionMinutos: 30, consultaId: null, googleEventId: null };
      await assertFails(addDoc(collection(db(medica), 'citas'), { ...datosCita, pacienteNombre: 'Ana Pérez' }));
      const cita = await assertSucceeds(addDoc(collection(db(medica), 'citas'), datosCita));
      await assertFails(updateDoc(doc(db(medica), cita.path), { pacienteNombre: 'Ana Pérez' }));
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

  describe('modelo v2', () => {
    it('otra médica no puede leer medicación, paraclínica, adjuntos, pendientes ni guías ajenas', async () => {
      for (const ruta of ['medicacion', 'paraclinica', 'adjuntos', 'pendientes']) {
        await assertSucceeds(getDocs(collection(db(medica), `pacientes/p1/${ruta}`)));
        await assertFails(getDocs(collection(db(otra), `pacientes/p1/${ruta}`)));
      }
      await assertFails(getDoc(doc(db(otra), 'pacientes/p1/adjuntos/a-abierta/trozos/0')));
      await assertSucceeds(getDoc(doc(db(medica), 'guias/g1')));
      await assertFails(getDoc(doc(db(otra), 'guias/g1')));
      await assertFails(getDocs(collection(db(otra), 'guias/g1/fragmentos')));
      await assertFails(addDoc(collection(db(otra), 'pacientes/p1/medicacion'), evento('cerrada')));
    });

    it('los eventos de una consulta cerrada no se modifican ni se borran; los de una abierta sí', async () => {
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/medicacion/e-cerrada'), { dosis: '20 mg' }));
      await assertFails(deleteDoc(doc(db(medica), 'pacientes/p1/medicacion/e-cerrada')));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/paraclinica/r-cerrada'), { valor: 6.5 }));
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1/medicacion/e-abierta'), { dosis: '20 mg' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/medicacion/e-abierta'), { consultaId: 'cerrada' }));
      await assertSucceeds(deleteDoc(doc(db(medica), 'pacientes/p1/medicacion/e-abierta')));
    });

    it('se cargan eventos en cualquier consulta del paciente, pero no en una que no existe', async () => {
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/medicacion'), evento('cerrada')));
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/paraclinica'), resultado('abierta')));
      await assertFails(addDoc(collection(db(medica), 'pacientes/p1/medicacion'), evento('no-existe')));
    });

    it('un error de carga se corrige con una anulación que apunta a un registro existente', async () => {
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/medicacion'), anulacion('e-cerrada')));
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/paraclinica'), anulacion('r-cerrada')));
      await assertFails(addDoc(collection(db(medica), 'pacientes/p1/medicacion'), anulacion('no-existe')));
      await assertFails(addDoc(collection(db(medica), 'pacientes/p1/paraclinica'), anulacion('e-cerrada')));
      const { anulaId, ...sinReferencia } = anulacion('e-cerrada');
      await assertFails(addDoc(collection(db(medica), 'pacientes/p1/medicacion'), sinReferencia));
      await assertFails(addDoc(collection(db(medica), 'pacientes/p1/medicacion'), { ...evento('cerrada'), anulaId }));
    });

    it('un adjunto se guarda con sus trozos en un lote; cada trozo pesa menos de 900 kB y el total hasta 5 MB', async () => {
      const f = db(medica);
      const guardar = (tamano: number, trozo: number) => {
        const lote = writeBatch(f);
        const ref = doc(collection(f, 'pacientes/p1/adjuntos'));
        lote.set(ref, { ...adjunto('abierta'), tamano });
        lote.set(doc(f, `${ref.path}/trozos/0`), { datos: bytes(trozo) });
        return lote.commit();
      };
      await assertSucceeds(guardar(1000, 1000));
      await assertFails(guardar(1000, 900 * 1024));
      await assertFails(guardar(6 * 1024 * 1024, 1000));
      await assertFails(setDoc(doc(f, 'pacientes/p1/adjuntos/no-existe/trozos/0'), { datos: bytes(10) }));
      await assertFails(setDoc(doc(f, 'pacientes/p1/adjuntos/a-abierta/trozos/1'), { datos: 'no son bytes' }));
    });

    it('un adjunto de una consulta abierta se corrige o se borra; de una cerrada, no', async () => {
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1/adjuntos/a-abierta'), { titulo: 'Hemograma completo' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/adjuntos/a-abierta'), { tamano: 10 }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/adjuntos/a-cerrada'), { titulo: 'Otro' }));
      await assertFails(deleteDoc(doc(db(medica), 'pacientes/p1/adjuntos/a-cerrada')));
      await assertSucceeds(deleteDoc(doc(db(medica), 'pacientes/p1/adjuntos/a-abierta/trozos/0')));
      await assertSucceeds(deleteDoc(doc(db(medica), 'pacientes/p1/adjuntos/a-abierta')));
    });

    it('un pendiente nace pendiente y solo pasa a hecho o descartado', async () => {
      await assertSucceeds(addDoc(collection(db(medica), 'pacientes/p1/pendientes'), pendiente()));
      await assertFails(addDoc(collection(db(medica), 'pacientes/p1/pendientes'), { ...pendiente(), estado: 'hecho' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/pendientes/pe1'), { texto: 'Otro' }));
      await assertSucceeds(updateDoc(doc(db(medica), 'pacientes/p1/pendientes/pe1'), { estado: 'hecho', consultaCierreId: 'abierta' }));
      await assertFails(updateDoc(doc(db(medica), 'pacientes/p1/pendientes/pe1'), { estado: 'pendiente' }));
      await assertFails(deleteDoc(doc(db(medica), 'pacientes/p1/pendientes/pe1')));
    });

    it('una guía se crea con sus fragmentos en un lote y es de su dueña', async () => {
      const f = db(medica);
      const lote = writeBatch(f);
      const ref = doc(collection(f, 'guias'));
      lote.set(ref, guia(medica.uid));
      lote.set(doc(f, `${ref.path}/fragmentos/0`), { orden: 0, seccion: 'Recomendaciones', texto: 'Texto ficticio' });
      await assertSucceeds(lote.commit());
      await assertFails(addDoc(collection(f, 'guias'), guia(otra.uid)));
      await assertFails(setDoc(doc(db(otra), 'guias/g1/fragmentos/1'), { orden: 1, seccion: 'X', texto: 'Y' }));
      await assertSucceeds(deleteDoc(doc(f, 'guias/g1/fragmentos/0')));
      await assertSucceeds(deleteDoc(doc(f, 'guias/g1')));
    });

    it('cada médica crea y cambia solo su clave; nadie la borra', async () => {
      const clave = { ownerId: medica.uid, frase: envoltorio(), recuperacion: envoltorio(), creado: serverTimestamp(), actualizado: serverTimestamp() };
      await assertSucceeds(getDoc(doc(db(medica), 'claves', medica.uid)));
      await assertFails(setDoc(doc(db(medica), 'claves', otra.uid), { ...clave, ownerId: otra.uid }));
      await assertSucceeds(setDoc(doc(db(medica), 'claves', medica.uid), clave));
      await assertFails(getDoc(doc(db(otra), 'claves', medica.uid)));
      await assertSucceeds(updateDoc(doc(db(medica), 'claves', medica.uid), { frase: envoltorio(), recuperacion: envoltorio(), actualizado: serverTimestamp() }));
      await assertFails(updateDoc(doc(db(medica), 'claves', medica.uid), { ownerId: otra.uid, actualizado: serverTimestamp() }));
      await assertFails(deleteDoc(doc(db(medica), 'claves', medica.uid)));
    });
  });
});

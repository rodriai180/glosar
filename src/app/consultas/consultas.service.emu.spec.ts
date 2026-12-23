import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, informeDeTexto, nuevaConsulta } from '../testing/emuladores';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { ConsultasService } from './consultas.service';

const { auth, providers, iniciarSesion } = emuladores('consultas-emu');

describe('ConsultasService contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let consultas: ConsultasService;
  let pacienteId: string;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers] });
    consultas = TestBed.inject(ConsultasService);
    await iniciarSesion('medica@glosar.test');
    pacienteId = await TestBed.inject(PacientesService).crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  const abrir = (fecha = new Date(2026, 11, 18, 10, 30)) => consultas.crear(pacienteId, nuevaConsulta(fecha, 'Dolor lumbar'));
  const mensajes = (consultaId: string, cantidad: number) =>
    hasta(consultas.mensajes(pacienteId, consultaId), (l) => l.length === cantidad && l.every((m) => m.creado));

  it('abre una consulta con fecha, tipo y motivo, y la lista con las más recientes primero', async () => {
    await abrir(new Date(2026, 10, 1));
    const id = await abrir(new Date(2026, 11, 18, 10, 30));
    const consulta = await firstValueFrom(consultas.consulta(pacienteId, id));
    expect(consulta).toMatchObject({ tipo: 'Control', tipoHistoria: 'Medicina interna', plantilla: { id: 'tipo-medicina-interna' }, motivo: 'Dolor lumbar', estado: 'abierta', informe: null });
    expect(consulta!.fecha.toDate()).toEqual(new Date(2026, 11, 18, 10, 30));
    const lista = await hasta(consultas.consultas(pacienteId), (l) => l.length === 2);
    expect(lista[0].id).toBe(id);
  });

  it('la historia de un paciente no incluye consultas de otro, y trae los informes', async () => {
    const otroId = await TestBed.inject(PacientesService).crear({ nombre: 'Luis Gómez', documento: '2', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    await consultas.crear(otroId, nuevaConsulta(new Date(2026, 11, 1), 'Fiebre', 'Urgencia'));
    const id = await abrir(new Date(2026, 11, 10));
    await consultas.cerrar(pacienteId, id, informeDeTexto('Motivo: dolor lumbar'));
    await abrir(new Date(2026, 11, 18));

    const historia = await hasta(consultas.consultas(pacienteId), (l) => l.length === 2 && !!l[1].informe?.confirmado);
    expect(historia.map((c) => [c.fecha.toDate().getDate(), c.motivo, c.informe?.secciones?.[0].campos[0].valor ?? null])).toEqual([
      [18, 'Dolor lumbar', null],
      [10, 'Dolor lumbar', 'Motivo: dolor lumbar'],
    ]);
  });

  it('guarda los mensajes de la consulta en orden', async () => {
    const id = await abrir();
    await consultas.enviarMensaje(pacienteId, id, 'Dolor de una semana', false);
    await consultas.enviarMensaje(pacienteId, id, 'Sin irradiación', false);
    expect((await mensajes(id, 2)).map((m) => [m.texto, m.origen, m.posterior])).toEqual([
      ['Dolor de una semana', 'texto', false],
      ['Sin irradiación', 'texto', false],
    ]);
  });

  it('de una nota de voz guarda solo el texto, marcado como voz', async () => {
    const id = await abrir();
    await consultas.enviarMensaje(pacienteId, id, 'Dolor lumbar hace tres días', false, 'voz');
    const [mensaje] = await mensajes(id, 1);
    expect(Object.keys(mensaje).sort()).toEqual(['autor', 'creado', 'id', 'origen', 'posterior', 'texto']);
    expect(mensaje).toMatchObject({ autor: 'medica', origen: 'voz', texto: 'Dolor lumbar hace tres días' });
  });

  it('cerrar guarda el informe confirmado y la consulta queda cerrada', async () => {
    const id = await abrir();
    await consultas.cerrar(pacienteId, id, informeDeTexto('Motivo: dolor lumbar'));
    const cerrada = await hasta(consultas.consulta(pacienteId, id), (c) => !!c?.informe?.confirmado);
    expect(cerrada).toMatchObject({ estado: 'cerrada', informe: informeDeTexto('Motivo: dolor lumbar') });
    expect(cerrada!.cerrada).not.toBeNull();
    await expect(
      consultas.cerrar(pacienteId, id, informeDeTexto('Otro informe')),
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('R3, R6 y R14: Cambiar datos corrige fecha, tipo, plantilla y motivo mientras está abierta; cerrada, no', async () => {
    const id = await abrir();
    const { id: pid, nombre, secciones } = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
    const datos = { fecha: new Date(2026, 11, 19, 8), tipo: 'Primera vez' as const, tipoHistoria: 'Geriatría (VGI)' as const, plantilla: { id: pid, nombre, secciones }, motivo: 'Caídas de Ana Pérez' };
    await consultas.cambiarDatos(pacienteId, id, datos);
    const cambiada = await hasta(consultas.consulta(pacienteId, id), (c) => c?.motivo === 'Caídas de Ana Pérez');

    // R6: el motivo se guarda seudonimizado; R14: el cambio queda en el registro de accesos
    let guardado = '';
    let entradas: string[] = [];
    await env.withSecurityRulesDisabled(async (contexto) => {
      const db = contexto.firestore();
      guardado = (await getDoc(doc(db, 'pacientes', pacienteId, 'consultas', id))).data()!['motivo'];
      entradas = (await getDocs(collection(db, 'registro'))).docs.map((d) => d.data()).filter((e) => e['entidadId'] === id).map((e) => e['accion']);
    });
    expect(guardado).not.toMatch(/Ana|Pérez/);
    expect(guardado).toContain('[PACIENTE');
    expect(entradas.sort()).toEqual(['crear', 'editar']);
    expect(cambiada).toMatchObject({ tipo: 'Primera vez', tipoHistoria: 'Geriatría (VGI)', plantilla: { id: 'tipo-vgi' }, estado: 'abierta' });
    expect(cambiada!.fecha.toDate()).toEqual(new Date(2026, 11, 19, 8));

    await consultas.cerrar(pacienteId, id, informeDeTexto('Informe'));
    await expect(consultas.cambiarDatos(pacienteId, id, { ...datos, motivo: 'Otro' })).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('cerrada, no acepta mensajes nuevos y sí notas posteriores', async () => {
    const id = await abrir();
    await consultas.enviarMensaje(pacienteId, id, 'Nota de la consulta', false);
    await consultas.cerrar(pacienteId, id, informeDeTexto('Informe'));

    const cerrada = await hasta(consultas.consulta(pacienteId, id), (c) => !!c?.cerrada);
    expect(cerrada!.estado).toBe('cerrada');
    await expect(consultas.enviarMensaje(pacienteId, id, 'Mensaje tarde', false)).rejects.toMatchObject({ code: 'permission-denied' });
    await consultas.enviarMensaje(pacienteId, id, 'Llamó para avisar que mejoró', true);

    expect((await mensajes(id, 2)).map((m) => [m.texto, m.posterior])).toEqual([
      ['Nota de la consulta', false],
      ['Llamó para avisar que mejoró', true],
    ]);
  });
});

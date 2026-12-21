import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { firstValueFrom } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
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

  const abrir = (fecha = new Date(2026, 11, 18, 10, 30)) => consultas.crear(pacienteId, { fecha, tipo: 'Control', motivo: 'Dolor lumbar' });
  const mensajes = (consultaId: string, cantidad: number) =>
    hasta(consultas.mensajes(pacienteId, consultaId), (l) => l.length === cantidad && l.every((m) => m.creado));

  it('abre una consulta con fecha, tipo y motivo, y la lista con las más recientes primero', async () => {
    await abrir(new Date(2026, 10, 1));
    const id = await abrir(new Date(2026, 11, 18, 10, 30));
    const consulta = await firstValueFrom(consultas.consulta(pacienteId, id));
    expect(consulta).toMatchObject({ tipo: 'Control', motivo: 'Dolor lumbar', estado: 'abierta', informe: null });
    expect(consulta!.fecha.toDate()).toEqual(new Date(2026, 11, 18, 10, 30));
    const lista = await hasta(consultas.consultas(pacienteId), (l) => l.length === 2);
    expect(lista[0].id).toBe(id);
  });

  it('la historia de un paciente no incluye consultas de otro, y trae los informes', async () => {
    const otroId = await TestBed.inject(PacientesService).crear({ nombre: 'Luis Gómez', documento: '2', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    await consultas.crear(otroId, { fecha: new Date(2026, 11, 1), tipo: 'Urgencia', motivo: 'Fiebre' });
    const id = await abrir(new Date(2026, 11, 10));
    await consultas.cerrar(pacienteId, id, { texto: 'Motivo: dolor lumbar', plantillaId: null, plantillaNombre: 'Plantilla por defecto' });
    await abrir(new Date(2026, 11, 18));

    const historia = await hasta(consultas.consultas(pacienteId), (l) => l.length === 2 && !!l[1].informe?.confirmado);
    expect(historia.map((c) => [c.fecha.toDate().getDate(), c.motivo, c.informe?.texto ?? null])).toEqual([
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
    await consultas.cerrar(pacienteId, id, { texto: 'Motivo: dolor lumbar', plantillaId: null, plantillaNombre: 'Plantilla por defecto' });
    const cerrada = await hasta(consultas.consulta(pacienteId, id), (c) => !!c?.informe?.confirmado);
    expect(cerrada).toMatchObject({ estado: 'cerrada', informe: { texto: 'Motivo: dolor lumbar', plantillaId: null, plantillaNombre: 'Plantilla por defecto' } });
    expect(cerrada!.cerrada).not.toBeNull();
    await expect(
      consultas.cerrar(pacienteId, id, { texto: 'Otro informe', plantillaId: null, plantillaNombre: 'Plantilla por defecto' }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('cerrada, no acepta mensajes nuevos y sí notas posteriores', async () => {
    const id = await abrir();
    await consultas.enviarMensaje(pacienteId, id, 'Nota de la consulta', false);
    await consultas.cerrar(pacienteId, id, { texto: 'Informe', plantillaId: null, plantillaNombre: 'Plantilla por defecto' });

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

import { TestBed } from '@angular/core/testing';
import { disableNetwork, enableNetwork, Firestore } from '@angular/fire/firestore';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { ConsultasService } from '../consultas/consultas.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, informeDeTexto, nuevaConsulta } from '../testing/emuladores';
import { HistoriaService } from './historia.service';
import { PacientesService } from './pacientes.service';

const { auth, providers, iniciarSesion } = emuladores('historia-emu');

describe('Historia del paciente contra los emuladores', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers] });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('arma la historia con el informe de las cerradas, las notas de las abiertas y las notas posteriores', async () => {
    const pacientes = TestBed.inject(PacientesService);
    const consultas = TestBed.inject(ConsultasService);
    const pacienteId = await pacientes.crear({ nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: '1980-03-05', telefono: null, email: null, direccion: null });
    await pacientes.enviarMensaje(pacienteId, 'Alérgica a la penicilina');
    await hasta(pacientes.mensajes(pacienteId), (l) => l.length === 1 && !!l[0].creado);
    const cerrada = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 2, 10), 'Presión arterial'));
    await consultas.cerrar(pacienteId, cerrada, informeDeTexto('PA 130/85. Control en un mes.'));
    await consultas.enviarMensaje(pacienteId, cerrada, 'Mejoró la cefalea', true);
    const abierta = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 18, 10), 'Dolor lumbar', 'Primera vez'));
    await consultas.enviarMensaje(pacienteId, abierta, 'Dolor de una semana', false);
    await hasta(consultas.mensajes(pacienteId, abierta), (l) => l.every((m) => m.creado));

    const historia = await TestBed.inject(HistoriaService).historia(pacienteId);
    expect(historia).toMatch(/^Paciente: \[PACIENTE\]\. Edad: \d+ años\./);
    expect(historia).not.toMatch(/Ana|1\.234\.567-8/);
    expect(historia).toContain('Consulta del 18/12/2026 (Primera vez). Motivo: Dolor lumbar.\nConsulta abierta, sin informe. Notas:\n- Dolor de una semana');
    expect(historia).toContain('Consulta del 02/12/2026 (Control). Motivo: Presión arterial.\nInforme:\nPlan: PA 130/85. Control en un mes.');
    expect(historia).toContain('Mejoró la cefalea');
    expect(historia).toContain('Alérgica a la penicilina');
  });

  // Firestore resuelve el guardado antes de actualizar los listeners abiertos: por un momento el mensaje no tiene
  // la hora del servidor. Sin red se ve siempre (en los emuladores el servidor suele contestar antes)
  it('una pregunta que todavía no tiene la hora del servidor entra igual en la historia', async () => {
    const pacientes = TestBed.inject(PacientesService);
    const consultas = TestBed.inject(ConsultasService);
    const firestore = TestBed.inject(Firestore);
    const pacienteId = await pacientes.crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    const consultaId = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 2, 10), 'Control'));
    await consultas.cerrar(pacienteId, consultaId, informeDeTexto('Sin cambios.'));
    await hasta(consultas.consultas(pacienteId), (l) => l[0]?.estado === 'cerrada');
    await disableNetwork(firestore);
    const guardados = Promise.all([
      pacientes.enviarMensaje(pacienteId, '¿Tiene alergias?'),
      consultas.enviarMensaje(pacienteId, consultaId, 'Mejoró', true),
    ]);
    await hasta(pacientes.mensajes(pacienteId), (l) => l.length === 1);
    await hasta(consultas.mensajes(pacienteId, consultaId), (l) => l.length === 1);

    const historia = await TestBed.inject(HistoriaService).historia(pacienteId);
    await enableNetwork(firestore);
    await guardados;
    expect(historia).toContain('¿Tiene alergias?');
    expect(historia).toContain('Mejoró');
  });

  it('la respuesta de la IA queda en el chat general como mensaje de la IA', async () => {
    const pacientes = TestBed.inject(PacientesService);
    const pacienteId = await pacientes.crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    await pacientes.enviarMensaje(pacienteId, 'resumime este paciente');
    await pacientes.enviarMensaje(pacienteId, 'Ana Pérez, sin consultas todavía.', 'ia');
    const mensajes = await hasta(pacientes.mensajes(pacienteId), (l) => l.length === 2 && l.every((m) => m.creado));
    expect(mensajes.map((m) => [m.autor, m.texto])).toEqual([
      ['medica', 'resumime este paciente'],
      ['ia', 'Ana Pérez, sin consultas todavía.'],
    ]);
  });
});

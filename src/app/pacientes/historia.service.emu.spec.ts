import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { ConsultasService } from '../consultas/consultas.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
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
    const cerrada = await consultas.crear(pacienteId, { fecha: new Date(2026, 11, 2, 10), tipo: 'Control', motivo: 'Presión arterial' });
    await consultas.cerrar(pacienteId, cerrada, { texto: 'PA 130/85. Control en un mes.', plantillaId: null, plantillaNombre: 'Plantilla por defecto' });
    await consultas.enviarMensaje(pacienteId, cerrada, 'Mejoró la cefalea', true);
    const abierta = await consultas.crear(pacienteId, { fecha: new Date(2026, 11, 18, 10), tipo: 'Primera vez', motivo: 'Dolor lumbar' });
    await consultas.enviarMensaje(pacienteId, abierta, 'Dolor de una semana', false);
    await hasta(consultas.mensajes(pacienteId, abierta), (l) => l.every((m) => m.creado));

    const historia = await TestBed.inject(HistoriaService).historia(pacienteId);
    expect(historia).toMatch(/^Paciente: \[PACIENTE\]\. Edad: \d+ años\./);
    expect(historia).not.toMatch(/Ana|1\.234\.567-8/);
    expect(historia).toContain('Consulta del 18/12/2026 (Primera vez). Motivo: Dolor lumbar.\nConsulta abierta, sin informe. Notas:\n- Dolor de una semana');
    expect(historia).toContain('Consulta del 02/12/2026 (Control). Motivo: Presión arterial.\nInforme:\nPA 130/85. Control en un mes.');
    expect(historia).toContain('Mejoró la cefalea');
    expect(historia).toContain('Alérgica a la penicilina');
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

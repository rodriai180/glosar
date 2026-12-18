import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { CitasService } from '../calendario/citas.service';
import { GoogleCalendarService } from '../calendario/google-calendar.service';
import { IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { paraInput } from '../shared/fechas';
import { ConId, Cita } from '../shared/modelo';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar } from '../testing/emuladores';
import { AsistenteService } from './asistente.service';

const { auth, providers, iniciarSesion } = emuladores('asistente-emu');

describe('Asistente contra los emuladores, con la IA simulada', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({
      providers: [providers, { provide: IaService, useValue: { conversar: vi.fn() } }, { provide: GoogleCalendarService, useValue: { conectado: () => false } }],
    });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('una cita creada por el asistente aparece en la agenda sin recargar', async () => {
    const pacienteId = await TestBed.inject(PacientesService).crear({ nombre: 'María López', documento: '1', fechaNacimiento: null, telefono: null });
    const manana = new Date(new Date().setHours(24, 0, 0, 0));
    const [fecha] = paraInput(manana).split('T');

    // La agenda escucha las citas del día antes de la orden
    const vistas: ConId<Cita>[][] = [];
    const agenda = TestBed.inject(CitasService)
      .citas(manana, new Date(new Date(manana).setHours(24)))
      .subscribe((citas) => vistas.push(citas));

    const ia = TestBed.inject(IaService) as unknown as { conversar: ReturnType<typeof vi.fn> };
    const pide = (name: string, args: object) => ({ contenido: { role: 'model', parts: [] }, funciones: [{ name, args }], texto: '' });
    ia.conversar
      .mockResolvedValueOnce(pide('buscar_paciente', { texto: 'María' }))
      .mockResolvedValueOnce(pide('crear_cita', { paciente_id: pacienteId, inicio: `${fecha}T10:00` }))
      .mockResolvedValueOnce({ contenido: { role: 'model', parts: [] }, funciones: [], texto: 'Listo.' });
    await TestBed.inject(AsistenteService).enviar('agendame a María mañana a las 10');

    await vi.waitFor(() => expect(vistas.at(-1)).toHaveLength(1));
    expect(vistas.at(-1)![0]).toMatchObject({ pacienteId, pacienteNombre: 'María López', duracionMinutos: 30 });
    expect(vistas.at(-1)![0].inicio.toDate()).toEqual(new Date(new Date(manana).setHours(10)));
    agenda.unsubscribe();
  });
});

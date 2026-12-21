import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import { CitasService } from './citas.service';
import { GoogleCalendarService } from './google-calendar.service';

const { auth, providers, iniciarSesion } = emuladores('citas-emu');

describe('Citas contra los emuladores, con Google Calendar simulado', () => {
  let env: RulesTestEnvironment;
  let pacienteId: string;
  const google = { conectado: vi.fn(), crear: vi.fn(), mover: vi.fn(), borrar: vi.fn() };
  const manana = new Date(new Date().setHours(24, 0, 0, 0));
  const alas = (hora: number, dia = manana) => new Date(new Date(dia).setHours(hora));
  const datos = () => ({ pacienteId, inicio: alas(10), duracionMinutos: 30 });

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    google.conectado.mockReset().mockReturnValue(true);
    google.crear.mockReset().mockResolvedValue('ev1');
    google.mover.mockReset().mockResolvedValue(undefined);
    google.borrar.mockReset().mockResolvedValue(undefined);
    TestBed.configureTestingModule({ providers: [providers, { provide: GoogleCalendarService, useValue: google }] });
    await iniciarSesion('medica@glosar.test');
    pacienteId = await TestBed.inject(PacientesService).crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  const delDia = (citas: CitasService) => citas.citas(manana, new Date(new Date(manana).setHours(24)));

  it('con Google conectado, crear guarda la cita (sin el nombre) con el id del evento, que lleva solo iniciales y hora', async () => {
    const citas = TestBed.inject(CitasService);
    await citas.crear(datos());
    expect(google.crear).toHaveBeenCalledWith({ titulo: 'Consulta A. P.', inicio: alas(10), duracionMinutos: 30 });
    const [cita] = await hasta(delDia(citas), (l) => l.length === 1);
    expect(cita).toEqual({ id: cita.id, ownerId: auth.currentUser!.uid, pacienteId, inicio: cita.inicio, duracionMinutos: 30, consultaId: null, googleEventId: 'ev1' });
    expect(cita.inicio.toDate()).toEqual(alas(10));
  });

  it('mover y cancelar cambian el evento en Google y después la cita', async () => {
    const citas = TestBed.inject(CitasService);
    await citas.crear(datos());
    const [cita] = await hasta(delDia(citas), (l) => l.length === 1);

    await citas.mover(cita, alas(15));
    expect(google.mover).toHaveBeenCalledWith('ev1', { titulo: 'Consulta A. P.', inicio: alas(15), duracionMinutos: 30 });
    const [movida] = await hasta(delDia(citas), (l) => l[0]?.inicio.toDate().getHours() === 15);

    await citas.cancelar(movida);
    expect(google.borrar).toHaveBeenCalledWith('ev1');
    await hasta(delDia(citas), (l) => l.length === 0);
  });

  it('si Google falla, la cita no cambia', async () => {
    const citas = TestBed.inject(CitasService);
    await citas.crear(datos());
    const [cita] = await hasta(delDia(citas), (l) => l.length === 1);
    google.mover.mockRejectedValue(new Error('Google Calendar respondió 500'));
    await expect(citas.mover(cita, alas(15))).rejects.toThrow();
    const [igual] = await hasta(delDia(citas), (l) => l.length === 1);
    expect(igual.inicio.toDate()).toEqual(alas(10));
  });

  it('sin Google conectado la cita se guarda sola, y al conectar se envían las futuras pendientes', async () => {
    const citas = TestBed.inject(CitasService);
    google.conectado.mockReturnValue(false);
    await citas.crear(datos());
    await citas.crear({ ...datos(), inicio: alas(9, new Date(2020, 0, 1)) });
    expect(google.crear).not.toHaveBeenCalled();
    await hasta(delDia(citas), (l) => l.length === 1 && l[0].googleEventId === null);

    google.conectado.mockReturnValue(true);
    google.crear.mockResolvedValue('ev2');
    await citas.sincronizarPendientes();
    expect(google.crear).toHaveBeenCalledExactlyOnceWith({ titulo: 'Consulta A. P.', inicio: alas(10), duracionMinutos: 30 });
    await hasta(delDia(citas), (l) => l[0]?.googleEventId === 'ev2');
  });

  it('una cita queda vinculada a la consulta que se abre desde ella', async () => {
    const citas = TestBed.inject(CitasService);
    const id = await citas.crear(datos());
    await citas.vincularConsulta(id, pacienteId, 'c1');
    await hasta(delDia(citas), (l) => l[0]?.consultaId === 'c1');
  });
});

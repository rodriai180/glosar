import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, DocumentData, getDocs } from 'firebase/firestore';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, nuevaConsulta } from '../testing/emuladores';
import { ConsultasService } from './consultas.service';
import { PendientesService } from './pendientes.service';

const { auth, providers, iniciarSesion } = emuladores('pendientes-emu');

describe('Pendientes y secciones cubiertas contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let pacienteId: string;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers] });
    await iniciarSesion('medica@glosar.test');
    pacienteId = await TestBed.inject(PacientesService).crear({ nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: null, telefono: null, email: null, direccion: null });
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('un pendiente creado hoy sigue abierto en la próxima consulta y se cierra al marcarlo hecho', async () => {
    const consultas = TestBed.inject(ConsultasService);
    const servicio = TestBed.inject(PendientesService);
    const hoy = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 21, 10), 'Control'));
    await servicio.crear(pacienteId, hoy, 'Preguntarle a Ana Pérez por la vista', 'ia');

    let datos: DocumentData[] = [];
    await env.withSecurityRulesDisabled(async (contexto) => {
      datos = (await getDocs(collection(contexto.firestore(), 'pacientes', pacienteId, 'pendientes'))).docs.map((d) => d.data());
    });
    expect(datos[0]).toMatchObject({ texto: 'Preguntarle a [PACIENTE] por la vista', autor: 'ia', consultaOrigenId: hoy, estado: 'pendiente', consultaCierreId: null });

    const proxima = await consultas.crear(pacienteId, nuevaConsulta(new Date(2027, 0, 21, 10), 'Control'));
    const [abierto] = await hasta(servicio.pendientes(pacienteId), (l) => l.length === 1 && !!l[0].creado);
    expect(abierto).toMatchObject({ texto: 'Preguntarle a Ana Pérez por la vista', estado: 'pendiente', consultaOrigenId: hoy });

    await servicio.cerrar(pacienteId, abierto.id, 'hecho', proxima);
    const [hecho] = await hasta(servicio.pendientes(pacienteId), (l) => l[0]?.estado === 'hecho');
    expect(hecho.consultaCierreId).toBe(proxima);
    await expect(servicio.cerrar(pacienteId, abierto.id, 'descartado', proxima)).rejects.toMatchObject({ code: 'permission-denied' });
  });

  it('las secciones cubiertas se suman sin repetirse y se pueden desmarcar', async () => {
    const consultas = TestBed.inject(ConsultasService);
    const id = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 21, 10), 'Control'));
    await consultas.marcarSecciones(pacienteId, id, ['Antecedentes', 'Plan']);
    await consultas.marcarSecciones(pacienteId, id, ['Plan', 'Examen']);
    await hasta(consultas.consulta(pacienteId, id), (c) => c?.seccionesCubiertas?.length === 3);
    await consultas.marcarSecciones(pacienteId, id, ['Plan'], false);
    const consulta = await hasta(consultas.consulta(pacienteId, id), (c) => c?.seccionesCubiertas?.length === 2);
    expect(consulta!.seccionesCubiertas).toEqual(['Antecedentes', 'Examen']);
  });
});

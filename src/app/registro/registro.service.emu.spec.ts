import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { ConsultasService } from '../consultas/consultas.service';
import { IaService } from '../ia/ia.service';
import { ImportarService } from '../importar-exportar/importar.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PlantillasService } from '../plantillas/plantillas.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, informeDeTexto, nuevaConsulta } from '../testing/emuladores';
import { RegistroService } from './registro.service';

const { auth, providers, iniciarSesion } = emuladores('registro-emu');

describe('Registro de accesos contra los emuladores', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers, { provide: IaService, useValue: {} }] });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('ver un paciente crea una entrada con el usuario, el paciente y la hora del servidor', async () => {
    const registro = TestBed.inject(RegistroService);
    await registro.registrar('ver', 'paciente', 'p1', 'p1');
    const [entrada] = await hasta(registro.entradas(null), (l) => l.length === 1 && !!l[0].fecha);
    const uid = auth.currentUser!.uid;
    expect(entrada).toMatchObject({ ownerId: uid, usuarioId: uid, accion: 'ver', entidad: 'paciente', entidadId: 'p1', pacienteId: 'p1' });
    expect(Math.abs(entrada.fecha.toMillis() - Date.now())).toBeLessThan(60_000);
  });

  it('cada tipo de cambio crea su entrada, y se puede filtrar por paciente', async () => {
    const pacientes = TestBed.inject(PacientesService);
    const consultas = TestBed.inject(ConsultasService);
    const plantillas = TestBed.inject(PlantillasService);
    const registro = TestBed.inject(RegistroService);

    const pacienteId = await pacientes.crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    await pacientes.enviarMensaje(pacienteId, 'Alérgica a la penicilina');
    const consultaId = await consultas.crear(pacienteId, nuevaConsulta(new Date(), 'Dolor'));
    await consultas.enviarMensaje(pacienteId, consultaId, 'Dolor de una semana', false);
    await consultas.cerrar(pacienteId, consultaId, informeDeTexto('Informe'));
    const plantillaId = await plantillas.crear({ nombre: 'Propia', tipoHistoria: 'Emergencia', secciones: [] });
    await plantillas.actualizar(plantillaId, { nombre: 'Propia', tipoHistoria: 'Emergencia', secciones: [{ titulo: 'Plan', instruccion: '', campos: [] }] });
    await plantillas.elegirParaTipo('Emergencia', plantillaId);
    await plantillas.borrar(plantillaId);
    const { pacienteId: importado } = await TestBed.inject(ImportarService).importar(
      { nombre: '', documento: '', antecedentes: '', consultas: [{ fecha: new Date(2025, 0, 1), motivo: 'Control', texto: 'Bien' }] },
      'Juan Gómez',
      '2',
    );

    const nombre = (id: string) => ({ [importado]: 'importado', [plantillaId]: 'plantilla', [consultaId]: 'consulta', [pacienteId]: 'paciente' })[id] ?? id;
    const esperadas = [
      'borrar plantilla plantilla',
      'cerrar consulta consulta',
      'crear consulta consulta',
      'crear paciente importado',
      'crear paciente paciente',
      'crear plantilla plantilla',
      'editar consulta consulta',
      'editar paciente paciente',
      'editar plantilla plantilla',
      'editar plantilla plantilla',
      'importar paciente importado',
    ].join();
    // Las entradas de un mismo lote pueden tener la misma hora, así que se comparan sin orden.
    // Se espera al conjunto exacto: la caché local puede traer por un momento entradas de un test anterior
    const descritas = (l: { accion: string; entidad: string; entidadId: string }[]) => l.map((e) => `${e.accion} ${e.entidad} ${nombre(e.entidadId)}`).sort().join();
    const todas = await hasta(registro.entradas(null), (l) => descritas(l) === esperadas && l.every((e) => e.fecha));
    expect(descritas(todas)).toBe(esperadas);
    const deAna = await hasta(registro.entradas(pacienteId), (l) => l.length === 5 && l.every((e) => e.pacienteId === pacienteId));
    expect(deAna.every((e) => e.pacienteId === pacienteId)).toBe(true);
  });

  it('un cambio que las reglas rechazan no deja entrada', async () => {
    const pacientes = TestBed.inject(PacientesService);
    const consultas = TestBed.inject(ConsultasService);
    const registro = TestBed.inject(RegistroService);
    const pacienteId = await pacientes.crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    const consultaId = await consultas.crear(pacienteId, nuevaConsulta(new Date(), 'Dolor'));
    await consultas.cerrar(pacienteId, consultaId, informeDeTexto('Informe'));

    // En una consulta cerrada solo se aceptan notas posteriores
    await expect(consultas.enviarMensaje(pacienteId, consultaId, 'Cambio del día', false)).rejects.toThrow();
    const entradas = await hasta(registro.entradas(null), (l) => l.length === 3 && l.every((e) => e.fecha && e.entidadId !== 'p1'));
    expect(entradas.map((e) => e.accion).sort()).toEqual(['cerrar', 'crear', 'crear']);
  });
});

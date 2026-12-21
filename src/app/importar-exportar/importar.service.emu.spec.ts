import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { firstValueFrom } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { porFecha } from '../evolucion/evolucion';
import { EvolucionService } from '../evolucion/evolucion.service';
import { IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import historial from './ejemplos/historial.md' with { loader: 'text' };
import titulos from './ejemplos/titulos.md' with { loader: 'text' };
import { ImportarService } from './importar.service';
import { separarConsultas } from './markdown';

const { auth, providers, iniciarSesion } = emuladores('importar-emu');

describe('Importación contra los emuladores', () => {
  let env: RulesTestEnvironment;
  const ia = { extraer: vi.fn() };

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers, { provide: IaService, useValue: ia }] });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('el archivo de ejemplo importado genera las consultas y, con la IA simulada, sus eventos confirmados', async () => {
    ia.extraer.mockResolvedValue({
      consultas: [
        { consulta: 1, medicacion: [{ tipo: 'inicio', farmaco: 'Enalapril', dosis: '10 mg por día', fecha: null }], paraclinica: [{ estudio: 'HbA1c', valor: '7,8', unidad: '%', fecha: '2025-02-01' }] },
        { consulta: 2, medicacion: [{ tipo: 'cambio', farmaco: 'Metformina', dosis: '1000 mg cada 12 horas', farmacoAnterior: 'Metformina', dosisAnterior: '850 mg' }], paraclinica: [{ estudio: 'HbA1c', valor: '7,1', unidad: '%' }] },
      ],
    });
    const archivo = separarConsultas(historial);
    const importador = TestBed.inject(ImportarService);
    const { pacienteId, consultaIds } = await importador.importar(archivo, 'Rosa Díaz', '2.345.678-9');
    const consultas = await hasta(TestBed.inject(ConsultasService).consultas(pacienteId), (l) => l.length === 3 && l.every((c) => c.creado));
    expect(consultas.map((c) => c.id).sort()).toEqual([...consultaIds].sort());

    const eventos = await importador.extraerEventos(pacienteId, archivo.consultas);
    await importador.guardarEventos(pacienteId, consultaIds, eventos);

    const evolucion = TestBed.inject(EvolucionService);
    const medicacion = await hasta(evolucion.medicacion(pacienteId), (l) => l.length === 2);
    expect(porFecha(medicacion).map((m) => [m.farmaco, m.fecha, m.consultaId])).toEqual([
      ['Enalapril', '2025-02-10', consultaIds[0]],
      ['Metformina', '2025-05-12', consultaIds[1]],
    ]);
    const paraclinica = await hasta(evolucion.paraclinica(pacienteId), (l) => l.length === 2);
    expect(porFecha(paraclinica).map((r) => [r.valor, r.fecha])).toEqual([
      [7.8, '2025-02-01'],
      [7.1, '2025-05-12'],
    ]);
  });

  it('crea el paciente, sus consultas cerradas con el texto como informe y los antecedentes en el chat general', async () => {
    const archivo = separarConsultas(titulos);
    const { pacienteId } = await TestBed.inject(ImportarService).importar(archivo, 'Lucía Fernández', '4.123.456-7');

    const paciente = await firstValueFrom(TestBed.inject(PacientesService).paciente(pacienteId));
    expect(paciente).toMatchObject({ nombre: 'Lucía Fernández', documento: '4.123.456-7', ownerId: auth.currentUser!.uid });
    const consultas = await hasta(TestBed.inject(ConsultasService).consultas(pacienteId), (l) => l.length === 3 && l.every((c) => c.creado));
    expect(consultas.map((c) => c.fecha.toDate().toLocaleDateString('es-UY'))).toEqual(['5/9/2025', '20/6/2025', '12/3/2025']);
    expect(consultas.every((c) => c.estado === 'cerrada' && c.informe?.plantillaNombre === 'Importado')).toBe(true);
    expect(consultas[2].informe?.texto).toContain('Refiere cansancio leve.');
    const mensajes = await hasta(TestBed.inject(PacientesService).mensajes(pacienteId), (l) => l.length === 1);
    expect(mensajes[0].texto).toContain('Alérgica a la amoxicilina.');
  });
});

import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, DocumentData, getDocs } from 'firebase/firestore';
import { ConsultasService } from '../consultas/consultas.service';
import { HistoriaService } from '../pacientes/historia.service';
import { pedidoDePregunta } from '../pacientes/historia';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, informeDeTexto, nuevaConsulta } from '../testing/emuladores';
import { EventosConfirmados } from './eventos';
import { medicacionAl } from './evolucion';
import { EvolucionService } from './evolucion.service';

const { auth, providers, iniciarSesion } = emuladores('evolucion-emu');

describe('Medicación y paraclínica contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let pacienteId: string;

  const eventos: EventosConfirmados = {
    medicacion: [
      { tipo: 'cambio', farmaco: 'Fexofenadina', dosis: '180 mg/día', farmacoAnterior: 'Loratadina', dosisAnterior: '10 mg/día', fecha: '2026-12-21', motivo: 'Ana Pérez refiere somnolencia' },
    ],
    paraclinica: [{ estudio: 'HbA1c', valor: 7.2, unidad: '%', fecha: '2026-12-01' }],
  };

  // Lo que quedó en Firestore, sin pasar por las reglas ni por el servicio
  async function guardados(coleccion: string) {
    let datos: DocumentData[] = [];
    await env.withSecurityRulesDisabled(async (contexto) => {
      datos = (await getDocs(collection(contexto.firestore(), 'pacientes', pacienteId, coleccion))).docs.map((d) => d.data());
    });
    return datos;
  }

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

  async function cerrarCon(datos: EventosConfirmados) {
    const consultas = TestBed.inject(ConsultasService);
    const consultaId = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 21, 10), 'Control'));
    await consultas.cerrar(pacienteId, consultaId, informeDeTexto('Cambio loratadina por fexofenadina desde hoy'), datos);
    return consultaId;
  }

  it('los eventos aceptados se guardan con el cierre, con la consulta de origen y el motivo seudonimizado', async () => {
    const consultaId = await cerrarCon(eventos);
    const [movimiento] = await guardados('medicacion');
    expect(movimiento).toMatchObject({ tipo: 'cambio', farmaco: 'Fexofenadina', fecha: '2026-12-21', consultaId, motivo: '[PACIENTE] refiere somnolencia' });
    expect(await guardados('paraclinica')).toEqual([expect.objectContaining({ tipo: 'resultado', estudio: 'HbA1c', valor: 7.2, adjuntoId: null, consultaId })]);

    const evolucion = TestBed.inject(EvolucionService);
    const medicacion = await hasta(evolucion.medicacion(pacienteId), (l) => l.length === 1);
    expect(medicacion[0]).toMatchObject({ motivo: 'Ana Pérez refiere somnolencia', anulado: false });
    expect(medicacionAl(medicacion, '2026-12-21').map((v) => v.farmaco)).toEqual(['Fexofenadina']);
  });

  it('sin eventos aceptados no se guarda ninguno', async () => {
    await cerrarCon({ medicacion: [], paraclinica: [] });
    expect(await guardados('medicacion')).toEqual([]);
    expect(await guardados('paraclinica')).toEqual([]);
  });

  it('anular deja el registro en el historial, marcado, y fuera de la medicación actual', async () => {
    await cerrarCon(eventos);
    const evolucion = TestBed.inject(EvolucionService);
    const [movimiento] = await hasta(evolucion.medicacion(pacienteId), (l) => l.length === 1);
    await evolucion.anular(pacienteId, 'medicacion', movimiento);

    const medicacion = await hasta(evolucion.medicacion(pacienteId), (l) => l[0]?.anulado);
    expect(medicacion).toHaveLength(1);
    expect(medicacionAl(medicacion, '2026-12-31')).toEqual([]);
    expect(await guardados('medicacion')).toHaveLength(2);
  });

  it('"¿Cuándo se cambió la loratadina?" lleva los eventos, con la consulta y la fecha, en el contexto de la IA', async () => {
    await cerrarCon(eventos);
    await hasta(TestBed.inject(EvolucionService).medicacion(pacienteId), (l) => l.length === 1);
    const historia = await TestBed.inject(HistoriaService).historia(pacienteId);
    const pedido = pedidoDePregunta(historia, '¿Cuándo se cambió la loratadina?');
    expect(pedido).toContain('- 21/12/2026: Cambio de Loratadina 10 mg/día a Fexofenadina 180 mg/día. Motivo: Ana Pérez refiere somnolencia (consulta del 21/12/2026)');
    expect(pedido).toContain('- 01/12/2026: HbA1c 7,2 % (consulta del 21/12/2026)');
  });
});

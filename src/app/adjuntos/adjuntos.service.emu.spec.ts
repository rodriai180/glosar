import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, collection, DocumentData, getDocs } from 'firebase/firestore';
import { ConsultasService } from '../consultas/consultas.service';
import { EvolucionService } from '../evolucion/evolucion.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, nuevaConsulta } from '../testing/emuladores';
import { AdjuntosService } from './adjuntos.service';
import { MENSAJE_GRANDE } from './trozos';

const { auth, providers, iniciarSesion } = emuladores('adjuntos-emu');

describe('Adjuntos contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let pacienteId: string;
  let consultaId: string;

  async function guardados(...ruta: string[]) {
    let datos: (DocumentData & { id: string })[] = [];
    await env.withSecurityRulesDisabled(async (contexto) => {
      datos = (await getDocs(collection(contexto.firestore(), 'pacientes', pacienteId, ...(ruta as [string])))).docs.map((d) => ({ id: d.id, ...d.data() }));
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
    pacienteId = await TestBed.inject(PacientesService).crear({ nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, email: null, direccion: null });
    consultaId = await TestBed.inject(ConsultasService).crear(pacienteId, nuevaConsulta(new Date(2026, 11, 21, 10), 'Control'));
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('guarda la foto cifrada en trozos con sus resultados, y se reconstruye idéntica', async () => {
    const servicio = TestBed.inject(AdjuntosService);
    const foto = new Uint8Array(2 * 1024 * 1024).map((_, i) => (i * 7) % 256);
    const archivo = new Blob([foto], { type: 'image/jpeg' });
    const resultados = [{ estudio: 'Hemoglobina', valor: 13.2, unidad: 'g/dL', fecha: '2026-12-10' }];
    const id = await servicio.guardar(pacienteId, consultaId, { archivo, tipo: 'foto', titulo: 'Hemograma', fechaEstudio: '2026-12-10' }, resultados);

    const [adjunto] = await hasta(servicio.adjuntos(pacienteId), (l) => l.length === 1);
    expect(adjunto).toMatchObject({ id, consultaId, tipo: 'foto', mime: 'image/jpeg', tamano: foto.length, trozos: 3, titulo: 'Hemograma', fechaEstudio: '2026-12-10' });
    const trozos = await guardados('adjuntos', id, 'trozos');
    expect(trozos.map((t) => t.id).sort()).toEqual(['0', '1', '2']);
    // Lo guardado no es la foto en claro
    expect((trozos[0]['datos'] as Bytes).toUint8Array().subarray(12, 40)).not.toEqual(foto.subarray(0, 28));

    const leido = new Uint8Array(await (await servicio.archivo(pacienteId, adjunto)).arrayBuffer());
    expect(leido).toEqual(foto);

    const paraclinica = await hasta(TestBed.inject(EvolucionService).paraclinica(pacienteId), (l) => l.length === 1);
    expect(paraclinica[0]).toMatchObject({ estudio: 'Hemoglobina', valor: 13.2, fecha: '2026-12-10', adjuntoId: id, consultaId });
  });

  it('un archivo de más de 5 MB se rechaza antes de escribir nada', async () => {
    const archivo = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'application/pdf' });
    await expect(TestBed.inject(AdjuntosService).guardar(pacienteId, consultaId, { archivo, tipo: 'pdf', titulo: 'Estudio', fechaEstudio: null }, [])).rejects.toThrow(MENSAJE_GRANDE);
    expect(await guardados('adjuntos')).toEqual([]);
  });
});

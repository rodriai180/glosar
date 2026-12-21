import { Timestamp } from 'firebase/firestore';
import { Anulacion, ConId, MovimientoMedicacion, ResultadoParaclinica } from '../shared/modelo';
import { conAnulados, evolucionComoTexto, medicacionAl, movimientoComoTexto, series } from './evolucion';

describe('evolución', () => {
  const creado = Timestamp.fromDate(new Date(2026, 0, 1));
  const mov = (id: string, tipo: MovimientoMedicacion['tipo'], farmaco: string, fecha: string, extra: Partial<MovimientoMedicacion> = {}): ConId<MovimientoMedicacion> => ({
    id,
    tipo,
    farmaco,
    dosis: null,
    farmacoAnterior: null,
    dosisAnterior: null,
    fecha,
    motivo: null,
    consultaId: 'c1',
    creado,
    ...extra,
  });
  const anulacion = (id: string, anulaId: string): ConId<Anulacion> => ({ id, tipo: 'anulacion', anulaId, consultaId: 'c1', creado });
  const resultado = (id: string, estudio: string, valor: number | string, fecha: string): ConId<ResultadoParaclinica> => ({
    id,
    tipo: 'resultado',
    estudio,
    valor,
    unidad: '%',
    fecha,
    consultaId: 'c1',
    adjuntoId: null,
    creado,
  });

  it('marca los anulados y saca las anulaciones', () => {
    const lista = conAnulados<MovimientoMedicacion>([mov('m1', 'inicio', 'Enalapril', '2026-01-10'), anulacion('a1', 'm1'), mov('m2', 'inicio', 'Loratadina', '2026-02-01')]);
    expect(lista.map((m) => [m.id, m.anulado])).toEqual([
      ['m1', true],
      ['m2', false],
    ]);
  });

  it('calcula la medicación a una fecha con inicios, cambios y suspensiones, sin los anulados', () => {
    const movimientos = conAnulados<MovimientoMedicacion>([
      mov('m1', 'inicio', 'Loratadina', '2026-01-10', { dosis: '10 mg/día' }),
      mov('m2', 'inicio', 'Enalapril', '2026-01-10', { dosis: '5 mg' }),
      mov('m3', 'cambio', 'Fexofenadina', '2026-03-01', { dosis: '180 mg', farmacoAnterior: 'loratadina', motivo: 'Somnolencia' }),
      mov('m4', 'cambio', 'Enalapril', '2026-04-01', { dosis: '10 mg', farmacoAnterior: 'Enalapril', dosisAnterior: '5 mg' }),
      mov('m5', 'suspension', 'Enalapril', '2026-05-01'),
      mov('m6', 'inicio', 'Metformina', '2026-02-01'),
      anulacion('a1', 'm6'),
    ]);
    const nombres = (fecha: string) => medicacionAl(movimientos, fecha).map((v) => `${v.farmaco} ${v.dosis}`);
    expect(nombres('2026-01-09')).toEqual([]);
    expect(nombres('2026-02-15')).toEqual(['Enalapril 5 mg', 'Loratadina 10 mg/día']);
    expect(nombres('2026-04-15')).toEqual(['Enalapril 10 mg', 'Fexofenadina 180 mg']);
    expect(nombres('2026-06-01')).toEqual(['Fexofenadina 180 mg']);
    expect(medicacionAl(movimientos, '2026-06-01')[0]).toMatchObject({ desde: '2026-03-01', motivo: 'Somnolencia', consultaId: 'c1' });
  });

  it('describe cada movimiento', () => {
    expect(movimientoComoTexto(mov('m', 'cambio', 'Fexofenadina', '2026-03-01', { farmacoAnterior: 'Loratadina', dosis: '180 mg' }))).toBe('Cambio de Loratadina a Fexofenadina 180 mg');
    expect(movimientoComoTexto(mov('m', 'suspension', 'Enalapril', '2026-03-01'))).toBe('Suspensión de Enalapril');
  });

  it('arma una serie por estudio con los valores numéricos, ordenados por fecha y sin anulados', () => {
    const resultados = conAnulados<ResultadoParaclinica>([
      resultado('r1', 'HbA1c', 7.8, '2026-06-01'),
      resultado('r2', 'HbA1c', 7.2, '2026-01-01'),
      resultado('r3', 'HbA1c', 9, '2026-03-01'),
      anulacion('a1', 'r3'),
      resultado('r4', 'Orina', 'negativo', '2026-01-01'),
      resultado('r5', 'Hba1c', 7.5, '2026-08-01'),
    ]);
    const lista = series(resultados);
    expect([...lista.keys()]).toEqual(['HbA1c']);
    expect(lista.get('HbA1c')).toEqual([
      { fecha: '2026-01-01', valor: 7.2 },
      { fecha: '2026-06-01', valor: 7.8 },
      { fecha: '2026-08-01', valor: 7.5 },
    ]);
  });

  it('pasa a texto la medicación y la paraclínica con la consulta de origen, sin los anulados', () => {
    const medicacion = conAnulados<MovimientoMedicacion>([
      mov('m1', 'inicio', 'Loratadina', '2026-01-10', { consultaId: 'c0' }),
      mov('m2', 'cambio', 'Fexofenadina', '2026-12-21', { farmacoAnterior: 'Loratadina', motivo: 'Somnolencia' }),
      mov('m3', 'inicio', 'Metformina', '2026-02-01'),
      anulacion('a1', 'm3'),
    ]);
    const paraclinica = conAnulados<ResultadoParaclinica>([resultado('r1', 'HbA1c', 7.2, '2026-12-01')]);
    const fechas = new Map([
      ['c0', new Date(2026, 0, 10)],
      ['c1', new Date(2026, 11, 21)],
    ]);
    const texto = evolucionComoTexto(medicacion, paraclinica, fechas, '2026-12-21');
    expect(texto).toContain('Medicación actual (registrada por la médica):\n- Fexofenadina, desde 21/12/2026');
    expect(texto).toContain('- 10/01/2026: Inicio de Loratadina (consulta del 10/01/2026)');
    expect(texto).toContain('- 21/12/2026: Cambio de Loratadina a Fexofenadina. Motivo: Somnolencia (consulta del 21/12/2026)');
    expect(texto).toContain('- 01/12/2026: HbA1c 7,2 % (consulta del 21/12/2026)');
    expect(texto).not.toContain('Metformina');
  });
});

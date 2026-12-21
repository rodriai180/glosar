import { eventosDelHistorial, lotesDeEventos, pedidoDeEventos, pedidoDePlantilla, plantillaDesdeRespuesta } from './historial';
import historial from './ejemplos/historial.md' with { loader: 'text' };
import { separarConsultas } from './markdown';

describe('historial importado', () => {
  const { consultas } = separarConsultas(historial);

  it('el ejemplo tiene tres consultas, numeradas con su fecha en los pedidos', () => {
    expect(consultas.length).toBe(3);
    for (const pedido of [pedidoDeEventos(consultas), pedidoDePlantilla(consultas)]) {
      expect(pedido).toContain('[1] Consulta del 10/02/2025');
      expect(pedido).toContain('[3] Consulta del 03/09/2025');
    }
  });

  it('reparte los eventos por consulta; sin fecha rigen desde su consulta y un número inválido se ignora', () => {
    const eventos = eventosDelHistorial(
      {
        consultas: [
          { consulta: 1, medicacion: [{ tipo: 'inicio', farmaco: 'Enalapril', dosis: '10 mg por día', fecha: null }], paraclinica: [{ estudio: 'HbA1c', valor: '7,8', unidad: '%', fecha: '2025-02-01' }] },
          { consulta: 2, medicacion: [], paraclinica: [{ estudio: 'HbA1c', valor: '7,1', unidad: '%', fecha: null }] },
          { consulta: 9, medicacion: [{ tipo: 'inicio', farmaco: 'Inventado' }], paraclinica: [] },
        ],
      },
      consultas,
    );
    expect(eventos).toHaveLength(3);
    expect(eventos[0].medicacion).toEqual([{ tipo: 'inicio', farmaco: 'Enalapril', dosis: '10 mg por día', farmacoAnterior: null, dosisAnterior: null, fecha: '2025-02-10', motivo: null }]);
    expect(eventos[0].paraclinica).toEqual([{ estudio: 'HbA1c', valor: '7,8', unidad: '%', fecha: '2025-02-01' }]);
    expect(eventos[1].paraclinica[0].fecha).toBe('2025-05-12');
    expect(eventos[2]).toEqual({ medicacion: [], paraclinica: [] });
  });

  it('un historial largo se guarda en varios lotes de consultas enteras, sin pasar el máximo de escrituras', () => {
    const resultado = { estudio: 'HbA1c', valor: 7, unidad: '%', fecha: '2025-01-01' };
    const con = (n: number) => ({ medicacion: [], paraclinica: Array.from({ length: n }, () => resultado) });
    expect(lotesDeEventos([con(3), con(0), con(4), con(2), con(10)], 6)).toEqual([[0], [2, 3], [4]]);
    expect(lotesDeEventos([con(0), con(0)])).toEqual([]);
    const largo = Array.from({ length: 100 }, () => con(5));
    expect(lotesDeEventos(largo).map((l) => l.length)).toEqual([90, 10]);
  });

  it('la plantilla propuesta toma un tipo de historia conocido o ninguno', () => {
    const secciones = [{ titulo: ' Motivo ', instruccion: ' Por qué consulta. ' }, { titulo: '', instruccion: 'x' }];
    expect(plantillaDesdeRespuesta({ nombre: 'Control', tipoHistoria: 'Medicina interna', secciones })).toEqual({
      nombre: 'Control',
      tipoHistoria: 'Medicina interna',
      secciones: [{ titulo: 'Motivo', instruccion: 'Por qué consulta.' }],
    });
    expect(plantillaDesdeRespuesta({ nombre: ' ', tipoHistoria: 'Otro', secciones: [] })).toMatchObject({ nombre: 'Plantilla del historial', tipoHistoria: null });
  });
});

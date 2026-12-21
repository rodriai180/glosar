import { eventosDesdeRespuesta, valorDeEstudio } from './eventos';

describe('eventos del informe', () => {
  it('"cambio loratadina por fexofenadina desde hoy" queda como un cambio con la fecha de la consulta', () => {
    const { medicacion } = eventosDesdeRespuesta(
      { medicacion: [{ tipo: 'cambio', farmaco: ' Fexofenadina ', dosis: '', farmacoAnterior: 'Loratadina', dosisAnterior: null, fecha: null, motivo: null }] },
      '2026-12-21',
    );
    expect(medicacion).toEqual([{ tipo: 'cambio', farmaco: 'Fexofenadina', dosis: null, farmacoAnterior: 'Loratadina', dosisAnterior: null, fecha: '2026-12-21', motivo: null }]);
  });

  it('descarta lo que no tiene tipo válido o fármaco, y los datos anteriores fuera de un cambio', () => {
    const { medicacion } = eventosDesdeRespuesta(
      {
        medicacion: [
          { tipo: 'diagnostico', farmaco: 'X' },
          { tipo: 'inicio', farmaco: '' },
          { tipo: 'inicio', farmaco: 'Enalapril', farmacoAnterior: 'Otro', fecha: '2026-12-01' },
        ],
      },
      '2026-12-21',
    );
    expect(medicacion).toEqual([{ tipo: 'inicio', farmaco: 'Enalapril', dosis: null, farmacoAnterior: null, dosisAnterior: null, fecha: '2026-12-01', motivo: null }]);
  });

  it('el valor queda como texto para revisarlo; una fecha inválida pasa a la de la consulta', () => {
    const { paraclinica } = eventosDesdeRespuesta(
      { paraclinica: [{ estudio: 'HbA1c', valor: '7,2', unidad: '%', fecha: 'ayer' }, { estudio: 'Orina', valor: 'negativo', unidad: null, fecha: '2026-12-10' }, { estudio: 'Glucemia', valor: '' }] },
      '2026-12-21',
    );
    expect(paraclinica).toEqual([
      { estudio: 'HbA1c', valor: '7,2', unidad: '%', fecha: '2026-12-21' },
      { estudio: 'Orina', valor: 'negativo', unidad: null, fecha: '2026-12-10' },
    ]);
    expect(eventosDesdeRespuesta({ paraclinica: [{ estudio: 'HbA1c', valor: '7', fecha: '2026-13-45' }] }, '2026-12-21').paraclinica[0].fecha).toBe('2026-12-21');
    expect(eventosDesdeRespuesta({}, '2026-12-21')).toEqual({ medicacion: [], paraclinica: [] });
  });

  it('al confirmar, el valor pasa a número con coma decimal y punto de miles; lo demás queda como texto', () => {
    expect(valorDeEstudio('250.000')).toBe(250000);
    expect(valorDeEstudio(' 7,2 ')).toBe(7.2);
    expect(valorDeEstudio('1.234,5')).toBe(1234.5);
    expect(valorDeEstudio('1.05')).toBe(1.05);
    expect(valorDeEstudio('0.012')).toBe(0.012);
    expect(valorDeEstudio('0.350')).toBe(0.35);
    expect(valorDeEstudio('7500')).toBe(7500);
    expect(valorDeEstudio('negativo')).toBe('negativo');
    expect(valorDeEstudio('1-2 por campo')).toBe('1-2 por campo');
  });
});

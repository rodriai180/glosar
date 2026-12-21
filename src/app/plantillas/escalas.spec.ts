import { ESCALAS, interpretar, respuestasValidas, resultado } from './escalas';

describe('Escalas', () => {
  it('Barthel: los casos de borde (100, 60, 55, 35, 20) caen en el rango correcto', () => {
    expect([100, 60, 55, 35, 20, 15].map((p) => interpretar('barthel', p))).toEqual([
      'Independiente',
      'Dependencia leve',
      'Dependencia moderada',
      'Dependencia grave',
      'Dependencia grave',
      'Dependencia total',
    ]);
  });

  it('Lawton y Brody, Pfeiffer y Yesavage, según sus rangos', () => {
    expect([8, 5, 1, 0].map((p) => interpretar('lawton', p))).toEqual(['Muy activo', 'Activo', 'Poco activo', 'Inactivo']);
    expect([2, 3, 5, 8].map((p) => interpretar('pfeiffer', p))).toEqual(['Normal', 'Deterioro cognitivo leve', 'Deterioro cognitivo moderado', 'Deterioro cognitivo importante']);
    expect([5, 6, 9, 10].map((p) => interpretar('yesavage', p))).toEqual(['Normal', 'Depresión probable', 'Depresión probable', 'Depresión establecida']);
  });

  it('el puntaje lo calcula el código a partir de las respuestas', () => {
    const barthel = ESCALAS.barthel.items.map((item) => item.opciones[0].valor);
    expect(ESCALAS.barthel.puntaje(barthel)).toBe(100);
    expect(resultado('barthel', [...barthel.slice(0, 9), 0])).toBe('Barthel: 90 de 100, dependencia leve');
    // Yesavage: "no" a estar satisfecho con su vida (ítem 1) puntúa; "sí" a estar de buen humor (ítem 5) no
    const yesavage = [0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0];
    expect(ESCALAS.yesavage.puntaje(yesavage)).toBe(1);
  });

  it('una escala con ítems sin evaluar no tiene puntaje', () => {
    expect(resultado('lawton', [1, 1, null, 1, 1, 1, 1, 1])).toBe('Lawton y Brody: incompleta, faltan 1 de 8 ítems');
    expect(resultado('lawton', Array(8).fill(null))).toBe('Lawton y Brody: sin evaluar');
  });

  it('solo cuentan respuestas que son opciones del ítem', () => {
    expect(respuestasValidas('barthel', [10, 3, 10, 85])).toEqual([10, null, 10, null, null, null, null, null, null, null]);
    expect(respuestasValidas('lawton', 'puntaje: 8')).toEqual(Array(8).fill(null));
  });
});

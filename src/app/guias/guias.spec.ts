import {
  cita,
  fragmentar,
  fragmentosParaPregunta,
  GuiaConFragmentos,
  LARGO_FRAGMENTO,
  palabrasClave,
  pideGuias,
  respuestaConCitas,
  SIN_INFORMACION,
  sugerenciasConCitas,
} from './guias';

const guia = (id: string, anio: number, ...textos: string[]): GuiaConFragmentos => ({
  guia: { id, nombre: `Guía ${id}`, sociedad: 'ESC', anio },
  fragmentos: textos.map((texto, orden) => ({ orden, seccion: `Sección ${orden + 1}`, texto })),
});

describe('fragmentar', () => {
  it('parte por los títulos de markdown y deja el texto anterior como introducción', () => {
    const fragmentos = fragmentar('Alcance de la guía.\n\n# Diagnóstico\nPresión mayor a 140.\n\n## Tratamiento\nCambios en el estilo de vida.\nSeguimiento.');
    expect(fragmentos).toEqual([
      { orden: 0, seccion: 'Introducción', texto: 'Alcance de la guía.' },
      { orden: 1, seccion: 'Diagnóstico', texto: 'Presión mayor a 140.' },
      { orden: 2, seccion: 'Tratamiento', texto: 'Cambios en el estilo de vida.\nSeguimiento.' },
    ]);
  });

  it('un párrafo largo sin líneas en blanco (copiado de un PDF) se parte por líneas y por largo', () => {
    const linea = 'Recomendación de la guía sobre el tema. '.repeat(20);
    const fragmentos = fragmentar(`# Metas\n${linea}\n${linea}\n${linea.repeat(8)}`);
    expect(fragmentos.length).toBeGreaterThan(3);
    expect(fragmentos.every((f) => f.seccion === 'Metas' && f.texto.length <= LARGO_FRAGMENTO)).toBe(true);
    expect(fragmentos.map((f) => f.texto).join(' ').replace(/\s+/g, ' ').trim()).toBe(`${linea}${linea}${linea.repeat(8)}`.trim());
  });

  it('una sección larga se parte por párrafos, con la misma sección', () => {
    const parrafo = 'a'.repeat(LARGO_FRAGMENTO * 0.6);
    const fragmentos = fragmentar(`# Metas\n${parrafo}\n\n${parrafo}\n\n${parrafo}`);
    expect(fragmentos.map((f) => f.seccion)).toEqual(['Metas', 'Metas', 'Metas']);
    expect(fragmentos.every((f) => f.texto.length <= LARGO_FRAGMENTO)).toBe(true);
  });
});

describe('selección de fragmentos', () => {
  it('palabras clave sin tildes, sin palabras vacías ni cortas', () => {
    expect(palabrasClave('¿Según las guías, cuál es la meta de presión arterial en el adulto mayor?')).toEqual(['meta', 'presion', 'arterial', 'adulto', 'mayor']);
  });

  it('con una guía de 2026 y otra de 2019 sobre el mismo tema, solo se envía la de 2026', () => {
    const guias = [guia('vieja', 2019, 'Meta de presión arterial: menor a 140/90.'), guia('nueva', 2026, 'Meta de presión arterial: menor a 130/80.')];
    const elegidos = fragmentosParaPregunta(guias, '¿Cuál es la meta de presión arterial?');
    expect(elegidos.map((f) => f.guia.id)).toEqual(['nueva']);
  });

  it('sin guías del tema en 2025 o después, se usa la del año anterior más reciente', () => {
    const guias = [
      guia('diabetes', 2026, 'Metformina como primera línea.'),
      guia('presion-2019', 2019, 'Meta de presión arterial: menor a 140/90.'),
      guia('presion-2023', 2023, 'Meta de presión arterial: menor a 130/80.'),
    ];
    const elegidos = fragmentosParaPregunta(guias, '¿Cuál es la meta de presión arterial?');
    expect(elegidos.map((f) => f.guia.id)).toEqual(['presion-2023']);
  });

  it('ordena por coincidencias y sin coincidencias no devuelve nada', () => {
    const guias = [guia('g', 2026, 'Caídas en el adulto mayor.', 'Presión arterial y caídas: presión arterial ortostática.')];
    expect(fragmentosParaPregunta(guias, 'presión arterial y caídas').map((f) => f.orden)).toEqual([1, 0]);
    expect(fragmentosParaPregunta(guias, '¿Dosis de insulina?')).toEqual([]);
    expect(fragmentosParaPregunta([], '¿Meta de presión?')).toEqual([]);
  });

  it('detecta los pedidos según las guías', () => {
    expect(pideGuias('Según las guías, ¿qué meta de LDL?')).toBe(true);
    expect(pideGuias('¿Qué dice la guía de la ESC?')).toBe(true);
    expect(pideGuias('¿Qué medicación toma?')).toBe(false);
  });
});

describe('citas', () => {
  const [fragmento] = fragmentosParaPregunta([guia('nueva', 2026, 'Meta de presión arterial: menor a 130/80.')], 'meta de presión');

  it('la respuesta lleva la cita armada con la guía, el año y la sección', () => {
    expect(respuestaConCitas({ respuesta: 'Menor a 130/80.', fragmentos: [1] }, [fragmento])).toBe(
      'Menor a 130/80.\n\nFuente: Guía nueva (ESC, 2026), sección "Sección 1"',
    );
  });

  it('con la IA simulada, la respuesta sin cita a una guía se descarta', () => {
    expect(respuestaConCitas({ respuesta: 'Menor a 120/80, según mi conocimiento.', fragmentos: [] }, [fragmento])).toBe(SIN_INFORMACION);
    expect(respuestaConCitas({ respuesta: 'Menor a 120/80.', fragmentos: [7] }, [fragmento])).toBe(SIN_INFORMACION);
  });

  it('las sugerencias sin un fragmento enviado se descartan', () => {
    const sugerencias = sugerenciasConCitas(
      [
        { texto: 'Meta de presión menor a 130/80.', fragmento: 1 },
        { texto: 'Pedir un ecocardiograma.', fragmento: 3 },
      ],
      [fragmento],
    );
    expect(sugerencias).toEqual([{ texto: 'Meta de presión menor a 130/80.', guia: 'Guía nueva', cita: cita(fragmento) }]);
  });
});

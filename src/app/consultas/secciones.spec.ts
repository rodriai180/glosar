import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { InformeSeccion } from '../shared/modelo';
import { conDatos, esquemaDeInforme, informeComoTexto, informeDesdeRespuesta, instruccionesDeInforme, OTROS_DATOS, seccionesDe } from './secciones';

describe('Informe por secciones', () => {
  const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'].secciones;

  it('la plantilla VGI tiene las 7 secciones del documento de la médica', () => {
    expect(vgi.map((s) => s.titulo)).toEqual(['Ficha patronímica', 'Motivo de consulta', 'Biomédico', 'Valoración funcional', 'Valoración mental', 'Valoración social', 'Examen físico']);
  });

  it('pide una clave por sección y campo, con los ítems de cada escala, y sin calcular puntajes', () => {
    const esquema = esquemaDeInforme(vgi) as unknown as { properties: Record<string, { properties: Record<string, { type: string }> }> };
    expect(Object.keys(esquema.properties)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5', 's6', 'otros', 'medicacion', 'paraclinica']);
    expect(esquema.properties['s3'].properties['c2'].type).toBe('array');
    const instrucciones = instruccionesDeInforme(vgi);
    expect(instrucciones).toContain('c2 (ABVD, escala Barthel)');
    expect(instrucciones).toContain('8. Trasladarse: 15 = Independiente (15)');
    expect(instrucciones).toContain('Nunca calcules el puntaje');
    expect(instrucciones).toContain('medicacion: lista de cambios de medicación');
  });

  it('arma las secciones con la respuesta; un puntaje que escriba la IA se ignora', () => {
    const informe = informeDesdeRespuesta(vgi, {
      s1: { c0: ' Derivada por su médico de cabecera ' },
      s3: { c1: [1, 1, 1, 1, 0, 1, 1, 1], c2: [10, 5, 10, 5, 10, 10, 10, 15, 15, 10], puntaje: 95, c4: 'Una caída en el baño' },
      puntajeBarthel: 95,
    });
    expect(informe).toHaveLength(7);
    expect(informe[1]).toEqual({ titulo: 'Motivo de consulta', campos: [{ nombre: 'Motivo de consulta', tipo: 'texto', valor: 'Derivada por su médico de cabecera' }] });
    expect(informe[3].campos[2]).toEqual({ nombre: 'ABVD', tipo: 'escala', escala: 'barthel', valor: [10, 5, 10, 5, 10, 10, 10, 15, 15, 10] });
    expect(JSON.stringify(informe)).not.toContain('95');
    expect(informe[4].campos[1]).toMatchObject({ escala: 'pfeiffer', valor: Array(10).fill(null) });
  });

  it('lo que no entra en ninguna sección va en "Otros datos"', () => {
    expect(informeDesdeRespuesta(vgi, { otros: 'Trae estudios la próxima' }).at(-1)).toEqual({
      titulo: OTROS_DATOS,
      campos: [{ nombre: OTROS_DATOS, tipo: 'texto', valor: 'Trae estudios la próxima' }],
    });
  });

  it('un informe de la v1 se lee como una sección con un campo de texto', () => {
    expect(seccionesDe({ texto: 'Motivo: control' })).toEqual([{ titulo: 'Informe', campos: [{ nombre: 'Informe', tipo: 'texto', valor: 'Motivo: control' }] }]);
    expect(informeComoTexto({ texto: 'Motivo: control' })).toBe('Motivo: control');
  });

  it('un informe sin ningún dato no se puede cerrar', () => {
    const vacio = informeDesdeRespuesta(vgi, {});
    expect(conDatos(vacio)).toBe(false);
    expect(conDatos(informeDesdeRespuesta(vgi, { s3: { c1: [1] } }))).toBe(true);
    expect(conDatos([{ titulo: 'Plan', campos: [{ nombre: 'Plan', tipo: 'lista', valor: ['  '] }] }])).toBe(false);
  });

  it('en texto, cada sección con sus campos y el resultado de las escalas', () => {
    const secciones: InformeSeccion[] = [
      { titulo: 'Motivo de consulta', campos: [{ nombre: 'Motivo de consulta', tipo: 'texto', valor: 'Caídas' }] },
      {
        titulo: 'Valoración funcional',
        campos: [
          { nombre: 'AAVD', tipo: 'texto', valor: '' },
          { nombre: 'ABVD', tipo: 'escala', escala: 'barthel', valor: [10, 5, 10, 5, 10, 10, 10, 15, 15, 10] },
          { nombre: 'Medicación', tipo: 'lista', valor: ['Enalapril 10 mg', 'AAS 100 mg'] },
        ],
      },
      { titulo: 'Examen físico', campos: [{ nombre: 'Examen físico', tipo: 'texto', valor: '' }] },
    ];
    expect(informeComoTexto({ secciones })).toBe(
      'Motivo de consulta: Caídas\nValoración funcional:\n- ABVD: Barthel: 100 de 100, independiente\n- Medicación: Enalapril 10 mg; AAS 100 mg\nExamen físico: sin datos',
    );
  });
});

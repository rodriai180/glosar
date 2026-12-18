import chatgpt from './ejemplos/chatgpt.md' with { loader: 'text' };
import sinFechas from './ejemplos/sin-fechas.md' with { loader: 'text' };
import titulos from './ejemplos/titulos.md' with { loader: 'text' };
import { separarConsultas } from './markdown';

const fechas = (md: string) => separarConsultas(md).consultas.map((c) => c.fecha.toLocaleDateString('es-UY'));

describe('separarConsultas', () => {
  it('separa por títulos con fechas en distintos formatos', () => {
    const archivo = separarConsultas(titulos);
    expect(fechas(titulos)).toEqual(['12/3/2025', '20/6/2025', '5/9/2025']);
    expect(archivo.consultas.map((c) => c.motivo)).toEqual(['Control de tiroides', 'Dolor de garganta de tres días, sin fiebre.', 'Control anual']);
    expect(archivo.consultas[0].texto).toBe('Refiere cansancio leve. Trae análisis de TSH del mes pasado.\nSe mantiene la dosis indicada.');
    expect(archivo.nombre).toBe('Lucía Fernández (ficticia)');
    expect(archivo.documento).toBe('4.123.456-7');
    expect(archivo.antecedentes).toContain('Alérgica a la amoxicilina.');
  });

  it('junta las secciones de la misma fecha de una conversación de ChatGPT', () => {
    const archivo = separarConsultas(chatgpt);
    expect(fechas(chatgpt)).toEqual(['14/1/2025', '2/4/2025']);
    expect(archivo.consultas[0].motivo).toBe('viene por dolor lumbar después de mudarse. Sin irradiación');
    expect(archivo.consultas[0].texto).toContain('Motivo: dolor lumbar tras una mudanza');
    expect(archivo.consultas[1].motivo).toBe('control, el dolor mejoró con reposo. Vuelve a caminar todos los días');
    expect(archivo.nombre).toBe('Martín Gómez (ficticio)');
    expect(archivo.documento).toBe('3.987.654-1');
  });

  it('sin fechas reconocibles no encuentra consultas', () => {
    expect(separarConsultas(sinFechas).consultas).toEqual([]);
  });

  it('ignora fechas que no existen y fechas en medio del texto', () => {
    expect(fechas('31/02/2025 consulta\n- 10/05/2025 análisis\nTrae análisis del 10/05/2025')).toEqual([]);
  });

  it('reconoce años de dos dígitos y "Fecha:"', () => {
    expect(fechas('Fecha: 3-7-25\nControl')).toEqual(['3/7/2025']);
  });

  it('recorta el motivo largo', () => {
    const [consulta] = separarConsultas(`## 01/01/2025\n${'palabra '.repeat(20)}`).consultas;
    expect(consulta.motivo.length).toBe(80);
    expect(consulta.motivo.endsWith('...')).toBe(true);
  });
});

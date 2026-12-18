import { textoDelPdf } from '../testing/pdf';
import { generarPdf } from './pdf';

describe('generarPdf', () => {
  it('arma un PDF válido con el texto, tildes incluidas', async () => {
    const pdf = generarPdf([
      { estilo: 'titulo', texto: 'José Núñez' },
      { estilo: 'texto', texto: '¿Dolor? Sí — desde (ayer)\\hoy' },
    ]);
    expect(pdf.type).toBe('application/pdf');
    const crudo = new TextDecoder('windows-1252').decode(await pdf.arrayBuffer());
    expect(crudo.startsWith('%PDF-1.4')).toBe(true);
    expect(crudo.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(await textoDelPdf(pdf)).toEqual(['José Núñez', '¿Dolor? Sí — desde (ayer)\\hoy']);
  });

  it('la tabla xref apunta al inicio de cada objeto', async () => {
    const bytes = new Uint8Array(await generarPdf([{ estilo: 'texto', texto: 'Hola' }]).arrayBuffer());
    const crudo = new TextDecoder('windows-1252').decode(bytes);
    const xref = +crudo.match(/startxref\n(\d+)/)![1];
    expect(crudo.slice(xref, xref + 4)).toBe('xref');
    const posiciones = [...crudo.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => +m[1]);
    posiciones.forEach((posicion, i) => expect(crudo.slice(posicion).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });

  it('corta las líneas largas y pasa a otra página cuando no entra', async () => {
    const parrafo = 'palabra '.repeat(400).trim();
    const pdf = generarPdf([{ estilo: 'texto', texto: parrafo }]);
    const lineas = await textoDelPdf(pdf);
    expect(lineas.length).toBeGreaterThan(20);
    expect(lineas.join(' ')).toBe(parrafo);
    expect(lineas.every((l) => l.length < 100)).toBe(true);
    const crudo = new TextDecoder('windows-1252').decode(await pdf.arrayBuffer());
    expect(crudo).toMatch(/\/Count 1 >>/);
    const largo = generarPdf([{ estilo: 'texto', texto: Array(120).fill('renglón').join('\n') }]);
    expect(new TextDecoder('windows-1252').decode(await largo.arrayBuffer())).toMatch(/\/Count 3 >>/);
  });
});

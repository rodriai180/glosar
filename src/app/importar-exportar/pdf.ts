// Generador mínimo de PDF de solo texto, sin dependencias: Helvetica (una de las fuentes estándar de PDF,
// no hace falta incrustarla) con codificación WinAnsi, que cubre tildes, eñes y signos del español. Hoja A4.

export interface Bloque {
  texto: string;
  estilo: 'titulo' | 'subtitulo' | 'texto' | 'secundario';
}

const ANCHO = 595.28;
const ALTO = 841.89;
const MARGEN = 56;
const ESTILOS = {
  titulo: { fuente: 'F2', tamano: 18, gris: 0, antes: 0 },
  subtitulo: { fuente: 'F2', tamano: 13, gris: 0, antes: 14 },
  texto: { fuente: 'F1', tamano: 11, gris: 0, antes: 4 },
  secundario: { fuente: 'F1', tamano: 9, gris: 0.4, antes: 4 },
};

// Anchos de Helvetica (en milésimas del tamaño) de los caracteres 32 a 126. La negrita es algo más ancha: se estima
const ANCHOS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584,
  584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278,
  556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const FACTOR_NEGRITA = 1.1;

// Caracteres fuera de Latin-1 que WinAnsi sí tiene
const WIN_ANSI: Record<string, number> = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

function codigo(caracter: string) {
  const c = caracter.charCodeAt(0);
  return WIN_ANSI[caracter] ?? ((c >= 32 && c <= 126) || (c >= 0xa0 && c <= 0xff) ? c : 63); // 63 es "?"
}

function anchoDe(texto: string, tamano: number, negrita: boolean) {
  let total = 0;
  for (const caracter of texto) {
    const base = caracter.normalize('NFD').charCodeAt(0);
    total += base >= 32 && base <= 126 ? ANCHOS[base - 32] : 556;
  }
  return (total * tamano * (negrita ? FACTOR_NEGRITA : 1)) / 1000;
}

// Corta el texto en líneas que entran en el ancho; una palabra más larga que la línea se corta donde haga falta
function lineas(texto: string, tamano: number, negrita: boolean) {
  const maximo = ANCHO - 2 * MARGEN;
  const entra = (linea: string) => anchoDe(linea, tamano, negrita) <= maximo;
  const resultado: string[] = [];
  for (const parrafo of texto.split('\n')) {
    let linea = '';
    for (let palabra of parrafo.split(' ')) {
      while (!entra(palabra)) {
        let corte = palabra.length - 1;
        while (corte > 1 && !entra(palabra.slice(0, corte))) corte--;
        if (linea) resultado.push(linea);
        resultado.push(palabra.slice(0, corte));
        linea = '';
        palabra = palabra.slice(corte);
      }
      const candidata = linea ? `${linea} ${palabra}` : palabra;
      if (entra(candidata)) linea = candidata;
      else {
        resultado.push(linea);
        linea = palabra;
      }
    }
    resultado.push(linea);
  }
  return resultado;
}

const cadena = (texto: string) =>
  '(' +
  [...texto]
    .map((caracter) => {
      const c = codigo(caracter);
      return c === 40 || c === 41 || c === 92 ? '\\' + caracter : String.fromCharCode(c);
    })
    .join('') +
  ')';

export function generarPdf(bloques: Bloque[]) {
  const paginas: string[][] = [[]];
  let y = ALTO - MARGEN;
  for (const bloque of bloques) {
    const { fuente, tamano, gris, antes } = ESTILOS[bloque.estilo];
    const alto = tamano * 1.35;
    y -= antes;
    for (const linea of lineas(bloque.texto, tamano, fuente === 'F2')) {
      if (y - alto < MARGEN) {
        paginas.push([]);
        y = ALTO - MARGEN;
      }
      y -= alto;
      if (linea) paginas.at(-1)!.push(`BT /${fuente} ${tamano} Tf ${gris} g 1 0 0 1 ${MARGEN} ${y.toFixed(2)} Tm ${cadena(linea)} Tj ET`);
    }
  }

  // Objetos: 1 catálogo, 2 páginas, 3 y 4 fuentes, y después cada página seguida de su contenido
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${paginas.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}] /Count ${paginas.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  paginas.forEach((comandos, i) => {
    const contenido = comandos.join('\n');
    objetos.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`,
      `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    );
  });

  // Cada carácter es un byte, así que el largo del texto es la posición en bytes que pide la tabla xref
  let pdf = '%PDF-1.4\n';
  const posiciones = objetos.map((objeto, i) => {
    const posicion = pdf.length;
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`;
    return posicion;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([Uint8Array.from(pdf, (caracter) => caracter.charCodeAt(0))], { type: 'application/pdf' });
}

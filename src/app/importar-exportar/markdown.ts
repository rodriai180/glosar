import { sinMarkdown } from '../shared/texto';

export interface ConsultaImportada {
  fecha: Date;
  motivo: string;
  texto: string;
}

export interface ArchivoImportado {
  nombre: string;
  documento: string;
  // Texto anterior a la primera fecha: se guarda en el chat general
  antecedentes: string;
  consultas: ConsultaImportada[];
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// 2025-03-12 | 12/03/2025, 12-3-25, 12.03.2025 | 12 de marzo de 2025, 12 marzo 2025 (también "setiembre")
const FECHA = new RegExp(
  String.raw`(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b|(\d{1,2})\s+(?:de\s+)?(${MESES.join('|')}|setiembre)\s+(?:del?\s+)?(\d{4})`,
  'i',
);
// Lo único que puede ir antes de la fecha en una línea que no es título: "Fecha:", "Consulta del", "Control"...
const PREFIJO = /^((fecha|consulta|control)( del?)?\s*:?\s*)?$/i;
const NOMBRE = /\b(?:paciente|nombre)\s*:\s*([^.\n]+)/i;
const DOCUMENTO = /\b(?:documento|c\.?\s?i\.?|dni|c[eé]dula)\s*:\s*([\d. -]*\d)/i;
const MAX_MOTIVO = 80;

const sinMarcas = (linea: string) => linea.replace(/[*_]/g, '').trim();

function aFecha(m: RegExpExecArray) {
  const [dia, mes, anio] = m[1]
    ? [+m[3], +m[2], +m[1]]
    : m[4]
      ? [+m[4], +m[5], m[6].length === 2 ? 2000 + +m[6] : +m[6]]
      : [+m[7], m[8].toLowerCase() === 'setiembre' ? 9 : MESES.indexOf(m[8].toLowerCase()) + 1, +m[9]];
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getDate() === dia && fecha.getMonth() === mes - 1 ? fecha : null;
}

// Una consulta empieza en un título que contiene una fecha, o en una línea que empieza con una fecha.
// El resto del título (sin la fecha) es el motivo.
function inicioDeConsulta(linea: string) {
  const limpia = sinMarcas(linea);
  const titulo = /^#{1,6}\s/.test(limpia);
  const texto = limpia.replace(/^#{1,6}\s*/, '');
  const m = FECHA.exec(texto);
  const antes = m ? texto.slice(0, m.index) : '';
  const conPrefijo = PREFIJO.test(antes.trim());
  const fecha = m && (titulo || conPrefijo) ? aFecha(m) : null;
  if (!m || !fecha) return null;
  const resto = `${conPrefijo ? '' : antes} ${texto.slice(m.index + m[0].length)}`;
  return { fecha, motivo: resto.replace(/^[\s:,.\-–—()]+|[\s:,.\-–—()]+$/g, '') };
}

const recortar = (texto: string) => (texto.length > MAX_MOTIVO ? texto.slice(0, MAX_MOTIVO - 3).trimEnd() + '...' : texto);

// Separa un archivo markdown (por ejemplo, una conversación exportada de ChatGPT) en consultas, una por fecha.
// Las secciones con la misma fecha se juntan en una sola consulta. Quedan de la más antigua a la más reciente.
export function separarConsultas(markdown: string): ArchivoImportado {
  const preambulo: string[] = [];
  const secciones: { fecha: Date; motivo: string; lineas: string[] }[] = [];
  let actual = preambulo;
  for (const linea of markdown.split(/\r?\n/)) {
    const inicio = inicioDeConsulta(linea);
    if (!inicio) {
      actual.push(linea);
      continue;
    }
    let seccion = secciones.find((s) => s.fecha.getTime() === inicio.fecha.getTime());
    if (!seccion) secciones.push((seccion = { ...inicio, lineas: [] }));
    seccion.motivo ||= inicio.motivo;
    actual = seccion.lineas;
  }

  const consultas = secciones
    .map(({ fecha, motivo, lineas }) => {
      const texto = sinMarkdown(lineas.join('\n'));
      const primera = texto.split('\n').find((l) => l.trim()) ?? '';
      return { fecha, motivo: recortar(motivo || primera.trim() || 'Consulta importada'), texto };
    })
    .sort((a, b) => a.fecha.getTime() - b.fecha.getTime());

  const antecedentes = sinMarkdown(preambulo.join('\n'));
  return {
    nombre: NOMBRE.exec(antecedentes)?.[1].trim() ?? '',
    documento: DOCUMENTO.exec(antecedentes)?.[1].trim() ?? '',
    antecedentes,
    consultas,
  };
}

import { Schema } from '@angular/fire/ai';
import { FragmentoGuia, Guia } from '../shared/modelo';
import { normalizar, sinMarkdown } from '../shared/texto';

// Guías clínicas (parte 29): se parten en fragmentos por sección y se buscan por palabras clave en el cliente
// (sin embeddings: ver docs/DEUDA_TECNICA.md)

export const LARGO_FRAGMENTO = 2000;
// Primero las guías de este año en adelante; si no hay sobre el tema, un año atrás por vez
export const ANIO_RECIENTE = 2025;
export const MAX_FRAGMENTOS = 8;
// La guía, sus fragmentos y la entrada del registro van en un lote (hasta 500 escrituras)
export const MAX_FRAGMENTOS_GUIA = 450;
export const MENSAJE_GUIA_LARGA = 'La guía es muy larga: cargala en partes (por ejemplo, un capítulo por vez).';

export type Fragmento = Pick<FragmentoGuia, 'orden' | 'seccion' | 'texto'>;

// Un párrafo largo se parte por líneas, y una línea larga por largo (en un espacio): el texto copiado de un PDF
// suele no tener líneas en blanco
function piezas(parrafo: string): string[] {
  if (parrafo.length <= LARGO_FRAGMENTO) return [parrafo];
  return parrafo.split('\n').flatMap((linea) => {
    const trozos: string[] = [];
    let resto = linea;
    while (resto.length > LARGO_FRAGMENTO) {
      const corte = resto.lastIndexOf(' ', LARGO_FRAGMENTO);
      const fin = corte > 0 ? corte : LARGO_FRAGMENTO;
      trozos.push(resto.slice(0, fin));
      resto = resto.slice(fin).trimStart();
    }
    return resto ? [...trozos, resto] : trozos;
  });
}

// Secciones por los títulos de markdown (# ...); una sección larga se parte por párrafos
export function fragmentar(texto: string): Fragmento[] {
  const secciones = [{ seccion: 'Introducción', parrafos: [] as string[] }];
  let parrafo = '';
  const cerrarParrafo = () => {
    if (parrafo) secciones.at(-1)!.parrafos.push(parrafo);
    parrafo = '';
  };
  for (const linea of texto.split(/\r?\n/)) {
    const titulo = /^#{1,6}\s+(.+)/.exec(linea.trim());
    if (titulo || !linea.trim()) cerrarParrafo();
    if (titulo) secciones.push({ seccion: titulo[1].trim(), parrafos: [] });
    else if (linea.trim()) parrafo = parrafo ? `${parrafo}\n${linea.trim()}` : linea.trim();
  }
  cerrarParrafo();
  const fragmentos: Fragmento[] = [];
  for (const { seccion, parrafos } of secciones) {
    let actual = '';
    for (const p of parrafos.flatMap(piezas)) {
      if (actual && actual.length + 2 + p.length > LARGO_FRAGMENTO) {
        fragmentos.push({ orden: fragmentos.length, seccion, texto: actual });
        actual = '';
      }
      actual = actual ? `${actual}\n\n${p}` : p;
    }
    if (actual) fragmentos.push({ orden: fragmentos.length, seccion, texto: actual });
  }
  return fragmentos;
}

const VACIAS = new Set(['segun', 'guias', 'guia', 'para', 'como', 'cual', 'cuales', 'cuando', 'donde', 'sobre', 'este', 'esta', 'estos', 'estas', 'paciente', 'tiene', 'debe', 'puede', 'hacer', 'dice', 'dicen', 'entre', 'desde', 'hasta', 'porque', 'pero', 'tambien', 'otra', 'otro', 'cada', 'tratamiento']);

// Palabras de 4 letras o más, sin tildes ni palabras vacías
export function palabrasClave(texto: string) {
  return [...new Set(normalizar(texto).match(/[\p{L}\p{N}]{4,}/gu) ?? [])].filter((p) => !VACIAS.has(p));
}

const puntaje = (fragmento: Fragmento, palabras: string[]) => {
  const texto = normalizar(`${fragmento.seccion} ${fragmento.texto}`);
  return palabras.reduce((total, palabra) => total + (texto.split(palabra).length - 1), 0);
};

export interface GuiaConFragmentos {
  guia: Pick<Guia, 'nombre' | 'sociedad' | 'anio'> & { id: string };
  fragmentos: Fragmento[];
}

export interface FragmentoElegido extends Fragmento {
  guia: GuiaConFragmentos['guia'];
}

// Los fragmentos sobre el tema de las guías más recientes: desde ANIO_RECIENTE, y si ninguna habla del tema,
// un año atrás por vez (o sea, desde el año de la más reciente que habla del tema). Entre esas, los de más coincidencias
export function fragmentosParaPregunta(guias: GuiaConFragmentos[], pregunta: string, desde = ANIO_RECIENTE): FragmentoElegido[] {
  const palabras = palabrasClave(pregunta);
  const conPuntaje = guias.flatMap(({ guia, fragmentos }) => fragmentos.map((f) => ({ ...f, guia, puntaje: puntaje(f, palabras) }))).filter((f) => f.puntaje > 0);
  if (!conPuntaje.length) return [];
  const umbral = Math.min(desde, Math.max(...conPuntaje.map((f) => f.guia.anio)));
  return conPuntaje
    .filter((f) => f.guia.anio >= umbral)
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, MAX_FRAGMENTOS)
    .map(({ puntaje: _, ...f }) => f);
}

export const cita = (f: FragmentoElegido) => `${f.guia.nombre} (${f.guia.sociedad}, ${f.guia.anio}), sección "${f.seccion}"`;

// "según las guías...", "qué dice la guía sobre...", "de acuerdo a las guías..."
export const pideGuias = (texto: string) => /\bguias?\b/.test(normalizar(texto));

export const SIN_INFORMACION = 'Las guías cargadas no tienen información sobre eso.';

const fragmentosNumerados = (fragmentos: FragmentoElegido[]) => fragmentos.map((f, i) => `[${i + 1}] ${cita(f)}:\n${f.texto}`).join('\n\n');

// La IA cita los fragmentos por número; las citas las arma la app con los datos guardados, así no se inventan
export const ESQUEMA_RESPUESTA = Schema.object({ properties: { respuesta: Schema.string(), fragmentos: Schema.array({ items: Schema.integer() }) } });

export interface RespuestaGuias {
  respuesta: string;
  fragmentos: number[];
}

export function pedidoSegunGuias(pregunta: string, fragmentos: FragmentoElegido[]) {
  return `Respondé la pregunta de la médica usando solo estos fragmentos de guías clínicas.
- No uses conocimiento propio: si los fragmentos no responden la pregunta, devolvé respuesta vacía y fragmentos vacíos.
- fragmentos: los números de los fragmentos de los que sale la respuesta.
- No diagnostiques ni interpretes datos del paciente: decí qué recomienda la guía.
- Respuesta breve, en texto plano, sin markdown.

Pregunta: ${pregunta}

Fragmentos:

${fragmentosNumerados(fragmentos)}`;
}

const citados = (numeros: number[], fragmentos: FragmentoElegido[]) => [...new Set(numeros)].filter((n) => n >= 1 && n <= fragmentos.length).map((n) => fragmentos[n - 1]);

// Una respuesta que no cita un fragmento enviado se descarta
export function respuestaConCitas({ respuesta, fragmentos: numeros }: RespuestaGuias, fragmentos: FragmentoElegido[]) {
  const fuentes = citados(numeros, fragmentos);
  if (!fuentes.length || !respuesta.trim()) return SIN_INFORMACION;
  return `${sinMarkdown(respuesta)}\n\nFuente: ${fuentes.map(cita).join('; ')}`;
}

export const ESQUEMA_SUGERENCIAS = Schema.object({
  properties: { sugerencias: Schema.array({ items: Schema.object({ properties: { texto: Schema.string(), fragmento: Schema.integer() } }) }) },
});

export interface Sugerencia {
  texto: string;
  guia: string;
  cita: string;
}

export function pedidoDeSugerencias(consulta: string, fragmentos: FragmentoElegido[]) {
  return `A partir de estos fragmentos de guías clínicas, listá recomendaciones de las guías que aplican a lo anotado en la consulta.
- Cada sugerencia sale de un solo fragmento: fragmento es su número.
- No uses conocimiento propio ni diagnostiques: solo lo que recomienda la guía, en una oración.
- Si ningún fragmento aplica, devolvé una lista vacía.

Consulta:
${consulta}

Fragmentos:

${fragmentosNumerados(fragmentos)}`;
}

export function sugerenciasConCitas(sugerencias: { texto: string; fragmento: number }[], fragmentos: FragmentoElegido[]): Sugerencia[] {
  return sugerencias.flatMap(({ texto, fragmento }) => {
    const [fuente] = citados([fragmento], fragmentos);
    return fuente && texto.trim() ? [{ texto: texto.trim(), guia: fuente.guia.nombre, cita: cita(fuente) }] : [];
  });
}

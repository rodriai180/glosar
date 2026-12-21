import { Escala } from '../shared/modelo';

// Escalas de la VGI (docs/ejemplos/VGI_Anamnesis.md). De cada ítem se guarda la respuesta (el valor de una opción,
// o null si no se evaluó); el puntaje y su interpretación los calcula este código, nunca la IA

export interface Opcion {
  valor: number;
  texto: string;
}

export interface DefinicionEscala {
  nombre: string;
  maximo: number;
  items: { texto: string; opciones: Opcion[] }[];
  puntaje: (respuestas: number[]) => number;
  // De mayor a menor: la interpretación es la del primer rango cuyo "desde" alcanza el puntaje
  rangos: { desde: number; texto: string }[];
}

const suma = (respuestas: number[]) => respuestas.reduce((total, valor) => total + valor, 0);
const siNo = (si: string, no: string): Opcion[] => [
  { valor: 1, texto: si },
  { valor: 0, texto: no },
];
const conPuntos = (...opciones: [number, string][]): Opcion[] => opciones.map(([valor, texto]) => ({ valor, texto: `${texto} (${valor})` }));

const LAWTON = ['Uso del teléfono', 'Hacer compras', 'Preparación de la comida', 'Cuidado de la casa', 'Lavado de ropa', 'Uso de medios de transporte', 'Responsabilidad respecto a su medicación', 'Manejo de asuntos económicos'];

const PFEIFFER = [
  '¿Qué día es hoy? (día, mes y año)',
  '¿Qué día de la semana es hoy?',
  '¿Dónde estamos ahora?',
  '¿Cuál es su dirección?',
  '¿Cuántos años tiene?',
  '¿Cuál es su fecha de nacimiento?',
  '¿Quién es ahora el presidente?',
  '¿Quién fue el presidente anterior?',
  '¿Cuáles son los dos apellidos de su madre?',
  'Restar de 3 en 3 desde 20 hasta 0',
];

// Yesavage de 15 preguntas: se guarda la respuesta (sí = 1, no = 0). En estas, puntúa el "no"; en el resto, el "sí"
const YESAVAGE = [
  '¿Está básicamente satisfecho con su vida?',
  '¿Ha renunciado a muchas de sus actividades e intereses?',
  '¿Siente que su vida está vacía?',
  '¿Se encuentra a menudo aburrido?',
  '¿Está de buen humor la mayor parte del tiempo?',
  '¿Teme que algo malo le pase?',
  '¿Se siente feliz la mayor parte del tiempo?',
  '¿Se siente a menudo desamparado?',
  '¿Prefiere quedarse en casa en lugar de salir y hacer cosas nuevas?',
  '¿Cree que tiene más problemas de memoria que la mayoría?',
  '¿Cree que es maravilloso estar vivo?',
  '¿Se siente inútil o despreciable como está ahora?',
  '¿Se siente lleno de energía?',
  '¿Siente que su situación es desesperada?',
  '¿Cree que la mayoría de la gente está mejor que usted?',
];
const YESAVAGE_PUNTUA_NO = [0, 4, 6, 10, 12];

export const ESCALAS: Record<Escala, DefinicionEscala> = {
  lawton: {
    nombre: 'Lawton y Brody',
    maximo: 8,
    items: LAWTON.map((texto) => ({ texto, opciones: siNo('Lo hace (1)', 'No lo hace o necesita ayuda (0)') })),
    puntaje: suma,
    rangos: [
      { desde: 8, texto: 'Muy activo' },
      { desde: 5, texto: 'Activo' },
      { desde: 1, texto: 'Poco activo' },
      { desde: 0, texto: 'Inactivo' },
    ],
  },
  barthel: {
    nombre: 'Barthel',
    maximo: 100,
    items: [
      { texto: 'Alimentación', opciones: conPuntos([10, 'Independiente'], [5, 'Necesita ayuda'], [0, 'Dependiente']) },
      { texto: 'Baño', opciones: conPuntos([5, 'Independiente'], [0, 'Dependiente']) },
      { texto: 'Vestirse', opciones: conPuntos([10, 'Independiente'], [5, 'Necesita ayuda'], [0, 'Dependiente']) },
      { texto: 'Arreglarse', opciones: conPuntos([5, 'Independiente'], [0, 'Dependiente']) },
      { texto: 'Deposiciones', opciones: conPuntos([10, 'Continente'], [5, 'Accidente ocasional'], [0, 'Incontinente']) },
      { texto: 'Micción', opciones: conPuntos([10, 'Continente'], [5, 'Accidente ocasional'], [0, 'Incontinente']) },
      { texto: 'Retrete', opciones: conPuntos([10, 'Independiente'], [5, 'Necesita ayuda'], [0, 'Dependiente']) },
      { texto: 'Trasladarse', opciones: conPuntos([15, 'Independiente'], [10, 'Mínima ayuda'], [5, 'Gran ayuda'], [0, 'Dependiente']) },
      { texto: 'Deambular', opciones: conPuntos([15, 'Independiente'], [10, 'Necesita ayuda'], [5, 'En silla de ruedas'], [0, 'Inmóvil']) },
      { texto: 'Escalones', opciones: conPuntos([10, 'Independiente'], [5, 'Necesita ayuda'], [0, 'Incapaz']) },
    ],
    puntaje: suma,
    rangos: [
      { desde: 100, texto: 'Independiente' },
      { desde: 60, texto: 'Dependencia leve' },
      { desde: 40, texto: 'Dependencia moderada' },
      { desde: 20, texto: 'Dependencia grave' },
      { desde: 0, texto: 'Dependencia total' },
    ],
  },
  pfeiffer: {
    nombre: 'Pfeiffer',
    maximo: 10,
    items: PFEIFFER.map((texto) => ({ texto, opciones: siNo('Error (1)', 'Correcto (0)') })),
    puntaje: suma,
    // Provisorio (rangos habituales por cantidad de errores): la plantilla VGI no los trae; ver "Decisiones a confirmar"
    rangos: [
      { desde: 8, texto: 'Deterioro cognitivo importante' },
      { desde: 5, texto: 'Deterioro cognitivo moderado' },
      { desde: 3, texto: 'Deterioro cognitivo leve' },
      { desde: 0, texto: 'Normal' },
    ],
  },
  yesavage: {
    nombre: 'Yesavage',
    maximo: 15,
    items: YESAVAGE.map((texto) => ({ texto, opciones: siNo('Sí', 'No') })),
    puntaje: (respuestas) => suma(respuestas.map((valor, i) => (YESAVAGE_PUNTUA_NO.includes(i) ? 1 - valor : valor))),
    rangos: [
      { desde: 10, texto: 'Depresión establecida' },
      { desde: 6, texto: 'Depresión probable' },
      { desde: 0, texto: 'Normal' },
    ],
  },
};

export function interpretar(escala: Escala, puntaje: number) {
  return ESCALAS[escala].rangos.find((rango) => puntaje >= rango.desde)!.texto;
}

// Respuestas vacías para una escala nueva
export const sinEvaluar = (escala: Escala) => ESCALAS[escala].items.map(() => null);

// Una respuesta que no es una de las opciones del ítem (por ejemplo, un puntaje que escribió la IA) no cuenta
export function respuestasValidas(escala: Escala, respuestas: unknown) {
  const lista = Array.isArray(respuestas) ? respuestas : [];
  return ESCALAS[escala].items.map((item, i) => (item.opciones.some((o) => o.valor === lista[i]) ? (lista[i] as number) : null));
}

// "Barthel: 85 de 100, dependencia leve", o cuántos ítems faltan evaluar
export function resultado(escala: Escala, respuestas: (number | null)[]) {
  const { nombre, maximo, puntaje } = ESCALAS[escala];
  const faltan = respuestas.filter((r) => r === null).length;
  if (faltan === respuestas.length) return `${nombre}: sin evaluar`;
  if (faltan) return `${nombre}: incompleta, faltan ${faltan} de ${respuestas.length} ítems`;
  const total = puntaje(respuestas as number[]);
  return `${nombre}: ${total} de ${maximo}, ${interpretar(escala, total).toLowerCase()}`;
}

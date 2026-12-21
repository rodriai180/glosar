import { DatosPaciente } from './modelo';
import { normalizar } from './texto';

// Capa de seudonimización (parte 23): lo que identifica al paciente se reemplaza por marcadores como [PACIENTE]
// o [DOCUMENTO] antes de guardar el texto clínico o mandarlo a la IA, y se vuelve a poner solo en pantalla.

export type Identificadores = Pick<DatosPaciente, 'nombre' | 'documento' | 'telefono' | 'email' | 'direccion'>;

// Orden de aplicación: el email y la dirección antes que el nombre (pueden contenerlo), el nombre completo antes que sus palabras
const PRIORIDAD = { email: 0, documento: 1, telefono: 2, direccion: 3, nombre: 4, palabra: 5 };
type Tipo = keyof typeof PRIORIDAD;

// Un número de documento o teléfono con menos dígitos no es real, y reemplazarlo rompería dosis y valores
const MIN_DIGITOS = 6;
// Palabras del nombre que no identifican ("de", "la" y "y" quedan afuera por cortas)
const PARTICULAS = ['del', 'las', 'los', 'van', 'von'];
// Letras que pueden venir con o sin tilde: "maria" y "María" son el mismo nombre
const VARIANTES: Record<string, string> = { a: 'aáàâä', e: 'eéèêë', i: 'iíìîï', o: 'oóòôö', u: 'uúùûü', n: 'nñ', c: 'cç' };
const MARCADOR = /\[[A-Z]+(?:_\d+)?\]/g;

const escapar = (caracter: string) => caracter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const digitos = (texto: string) => texto.replace(/\D/g, '');

// Sin distinguir mayúsculas ni tildes, con espacios flexibles y sin cortar palabras ("Ana" no está en "Mariana")
function patronDeTexto(texto: string) {
  const cuerpo = [...normalizar(texto).trim()].map((c) => (/\s/.test(c) ? '\\s+' : VARIANTES[c] ? `[${VARIANTES[c]}]` : escapar(c))).join('');
  return new RegExp(`(?<![\\p{L}\\p{N}])${cuerpo}(?![\\p{L}\\p{N}])`, 'giu');
}

// "12.345.678-9", "12345678-9" y "123456789" son el mismo documento
function patronDeNumero(texto: string) {
  const solo = digitos(texto);
  return solo.length < MIN_DIGITOS ? null : new RegExp(`(?<!\\d)${[...solo].join('[\\s.()-]*')}(?!\\d)`, 'g');
}

export const palabrasDelNombre = (nombre: string) =>
  nombre.split(/\s+/).filter((palabra) => normalizar(palabra).length >= 3 && !PARTICULAS.includes(normalizar(palabra)));

export class Seudonimos {
  private reglas: { tipo: Tipo; patron: RegExp; marcador: string }[] = [];
  private readonly reales = new Map<string, string>();

  regla(tipo: Tipo, valor: string | null, marcador: string) {
    const patron = valor && (tipo === 'documento' || tipo === 'telefono' ? patronDeNumero(valor) : valor.trim() && patronDeTexto(valor));
    if (!patron) return;
    this.reglas = [...this.reglas, { tipo, patron, marcador }].sort((a, b) => PRIORIDAD[a.tipo] - PRIORIDAD[b.tipo]);
    if (!this.reales.has(marcador)) this.reales.set(marcador, valor!.trim());
  }

  ocultar(texto: string) {
    return this.reglas.reduce((resultado, { patron, marcador }) => resultado.replace(patron, marcador), texto);
  }

  // Los marcadores sin dato conocido (por ejemplo [NOMBRE], que la IA usa para cualquier persona) quedan como están
  mostrar(texto: string) {
    return texto.replace(MARCADOR, (marcador) => this.reales.get(marcador) ?? marcador);
  }

  // Lo mismo, en todos los textos de un objeto (respuestas de funciones, argumentos)
  ocultarTodo<T>(valor: T): T {
    return recorrer(valor, (texto) => this.ocultar(texto));
  }

  mostrarTodo<T>(valor: T): T {
    return recorrer(valor, (texto) => this.mostrar(texto));
  }
}

// Solo entra en arrays y objetos planos: un Timestamp u otra clase queda como está
function recorrer<T>(valor: T, cambiar: (texto: string) => string): T {
  if (typeof valor === 'string') return cambiar(valor) as T;
  if (Array.isArray(valor)) return valor.map((v) => recorrer(v, cambiar)) as T;
  if (valor && Object.getPrototypeOf(valor) === Object.prototype) return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, recorrer(v, cambiar)])) as T;
  return valor;
}

// Un paciente: el nombre completo pasa a [PACIENTE] y cada palabra suelta a [PACIENTE_1], [PACIENTE_2]..., para que en
// pantalla vuelva lo mismo que se escribió ("Sra. Rodríguez", o "dolores" si la paciente se llama María Dolores)
export function seudonimosDe(paciente: Identificadores) {
  const seudonimos = new Seudonimos();
  seudonimos.regla('email', paciente.email, '[EMAIL]');
  seudonimos.regla('documento', paciente.documento, '[DOCUMENTO]');
  seudonimos.regla('telefono', paciente.telefono, '[TELEFONO]');
  seudonimos.regla('direccion', paciente.direccion, '[DIRECCION]');
  seudonimos.regla('nombre', paciente.nombre, '[PACIENTE]');
  palabrasDelNombre(paciente.nombre).forEach((palabra, i) => seudonimos.regla('palabra', palabra, `[PACIENTE_${i + 1}]`));
  return seudonimos;
}

// Varios pacientes (asistente): cada palabra de los nombres tiene su marcador ([NOMBRE_1], [NOMBRE_2]...), así la IA
// distingue a los pacientes y la médica puede nombrarlos en parte ("agendame a María"). Los marcadores no cambian
// mientras dura la conversación: se agregan los de los pacientes nuevos
export class SeudonimosDeVarios extends Seudonimos {
  private readonly vistos = new Set<string>();
  private readonly cuenta: Record<string, number> = {};

  agregar(pacientes: Identificadores[]) {
    for (const paciente of pacientes) {
      this.nuevo('email', paciente.email, 'EMAIL');
      this.nuevo('documento', paciente.documento, 'DOCUMENTO');
      this.nuevo('telefono', paciente.telefono, 'TELEFONO');
      this.nuevo('direccion', paciente.direccion, 'DIRECCION');
      for (const palabra of palabrasDelNombre(paciente.nombre)) this.nuevo('palabra', palabra, 'NOMBRE');
    }
    return this;
  }

  private nuevo(tipo: Tipo, valor: string | null, prefijo: string) {
    if (!valor) return;
    const clave = `${tipo}:${tipo === 'documento' || tipo === 'telefono' ? digitos(valor) : normalizar(valor).trim()}`;
    if (this.vistos.has(clave)) return;
    this.vistos.add(clave);
    this.cuenta[prefijo] = (this.cuenta[prefijo] ?? 0) + 1;
    this.regla(tipo, valor, `[${prefijo}_${this.cuenta[prefijo]}]`);
  }
}

import { formatDate } from '@angular/common';
import { Schema } from '@angular/fire/ai';
import { Eventos, EventosConfirmados, eventosDesdeRespuesta, INSTRUCCIONES_EVENTOS, PROPIEDADES_EVENTOS } from '../evolucion/eventos';
import { diaIso } from '../shared/fechas';
import { TIPOS_HISTORIA, TipoHistoria } from '../shared/modelo';
import { ConsultaImportada } from './markdown';

// Lo que la IA saca del historial importado (parte 30), en una sola llamada por archivo: los eventos de medicación
// y paraclínica de cada consulta, y una plantilla con las secciones que la médica usa siempre.
// Los textos van seudonimizados por IaService, con los datos del paciente importado

const consultasNumeradas = (consultas: ConsultaImportada[]) =>
  consultas.map((c, i) => `[${i + 1}] Consulta del ${formatDate(c.fecha, 'dd/MM/yyyy', 'en-US')}\n${c.texto || c.motivo}`).join('\n\n');

export const ESQUEMA_EVENTOS_DEL_HISTORIAL = Schema.object({
  properties: { consultas: Schema.array({ items: Schema.object({ properties: { consulta: Schema.integer(), ...PROPIEDADES_EVENTOS } }) }) },
});

export function pedidoDeEventos(consultas: ConsultaImportada[]) {
  return `Estas son consultas de un paciente importadas de un archivo, numeradas y con su fecha. Devolvé en consultas un elemento por cada consulta
en la que la médica indicó cambios de medicación o anotó resultados de estudios (las demás no van), con consulta: su número, y:
${INSTRUCCIONES_EVENTOS}

${consultasNumeradas(consultas)}`;
}

// Un Eventos por consulta, en el orden de las consultas; sin fecha, rige desde la fecha de su consulta
export function eventosDelHistorial(respuesta: { consultas?: Record<string, unknown>[] }, consultas: ConsultaImportada[]): Eventos[] {
  const porConsulta = consultas.map((): Eventos => ({ medicacion: [], paraclinica: [] }));
  for (const item of respuesta.consultas ?? []) {
    const indice = Number(item['consulta']) - 1;
    if (!porConsulta[indice]) continue;
    const { medicacion, paraclinica } = eventosDesdeRespuesta(item, diaIso(consultas[indice].fecha));
    porConsulta[indice].medicacion.push(...medicacion);
    porConsulta[indice].paraclinica.push(...paraclinica);
  }
  return porConsulta;
}

// Hasta 500 escrituras por lote, contando la entrada del registro
export const ESCRITURAS_POR_LOTE = 450;

// Índices de las consultas con eventos, agrupados para que cada lote no pase de ESCRITURAS_POR_LOTE
// (una consulta con más eventos que eso va sola en su lote)
export function lotesDeEventos(eventos: EventosConfirmados[], maximo = ESCRITURAS_POR_LOTE): number[][] {
  const lotes: number[][] = [];
  let actual: number[] = [];
  let escrituras = 0;
  eventos.forEach(({ medicacion, paraclinica }, i) => {
    const cantidad = medicacion.length + paraclinica.length;
    if (!cantidad) return;
    if (actual.length && escrituras + cantidad > maximo) {
      lotes.push(actual);
      actual = [];
      escrituras = 0;
    }
    actual.push(i);
    escrituras += cantidad;
  });
  if (actual.length) lotes.push(actual);
  return lotes;
}

export interface PlantillaPropuesta {
  nombre: string;
  tipoHistoria: TipoHistoria | null;
  secciones: { titulo: string; instruccion: string }[];
}

export const ESQUEMA_PLANTILLA = Schema.object({
  properties: {
    nombre: Schema.string(),
    tipoHistoria: Schema.enumString({ enum: [...TIPOS_HISTORIA, 'Otro'] }),
    secciones: Schema.array({ items: Schema.object({ properties: { titulo: Schema.string(), instruccion: Schema.string() } }) }),
  },
});

export function pedidoDePlantilla(consultas: ConsultaImportada[]) {
  return `Estas son consultas que escribió una médica. Proponé una plantilla de informe con las secciones que ella usa siempre, en el orden en que las usa.
- secciones: título corto y una instrucción de una oración para completar la sección. Solo las secciones que aparecen en la mayoría de las consultas.
- tipoHistoria: el tipo de historia de estas consultas (${TIPOS_HISTORIA.join(', ')}) u Otro.
- nombre: nombre corto de la plantilla.
- No copies datos de los pacientes en la plantilla.

${consultasNumeradas(consultas)}`;
}

export function plantillaDesdeRespuesta({ nombre, tipoHistoria, secciones }: { nombre: string; tipoHistoria: string; secciones: PlantillaPropuesta['secciones'] }): PlantillaPropuesta {
  return {
    nombre: nombre.trim() || 'Plantilla del historial',
    tipoHistoria: (TIPOS_HISTORIA as readonly string[]).includes(tipoHistoria) ? (tipoHistoria as TipoHistoria) : null,
    secciones: secciones.map((s) => ({ titulo: s.titulo.trim(), instruccion: s.instruccion.trim() })).filter((s) => s.titulo),
  };
}

import { Schema } from '@angular/fire/ai';
import { MovimientoMedicacion, ResultadoParaclinica } from '../shared/modelo';

// Medicación y paraclínica que salen del informe (parte 25): se piden en la misma llamada que el informe
// y la médica los acepta, corrige o descarta antes de cerrar

export type MedicacionPropuesta = Pick<MovimientoMedicacion, 'tipo' | 'farmaco' | 'dosis' | 'farmacoAnterior' | 'dosisAnterior' | 'fecha' | 'motivo'>;
// Mientras la médica revisa, el valor es el texto tal cual; recién al confirmar pasa a número si lo es
export type ParaclinicaPropuesta = Pick<ResultadoParaclinica, 'estudio' | 'unidad' | 'fecha'> & { valor: string };
export type ParaclinicaConfirmada = Pick<ResultadoParaclinica, 'estudio' | 'valor' | 'unidad' | 'fecha'>;

export interface Eventos {
  medicacion: MedicacionPropuesta[];
  paraclinica: ParaclinicaPropuesta[];
}

export interface EventosConfirmados {
  medicacion: MedicacionPropuesta[];
  paraclinica: ParaclinicaConfirmada[];
}

export const SIN_EVENTOS: Eventos & EventosConfirmados = { medicacion: [], paraclinica: [] };

const TIPOS: MovimientoMedicacion['tipo'][] = ['inicio', 'cambio', 'suspension'];
const opcional = () => Schema.string({ nullable: true });

export const PROPIEDADES_EVENTOS = {
  medicacion: Schema.array({
    items: Schema.object({
      properties: {
        tipo: Schema.enumString({ enum: TIPOS }),
        farmaco: Schema.string(),
        dosis: opcional(),
        farmacoAnterior: opcional(),
        dosisAnterior: opcional(),
        fecha: opcional(),
        motivo: opcional(),
      },
    }),
  }),
  paraclinica: Schema.array({
    items: Schema.object({ properties: { estudio: Schema.string(), valor: Schema.string(), unidad: opcional(), fecha: opcional() } }),
  }),
};

export const INSTRUCCIONES_EVENTOS = `medicacion: lista de cambios de medicación que indicó la médica en esta consulta (vacía si no hay). Cada uno:
  tipo: inicio, cambio o suspension. farmaco: el que empieza, el que queda después del cambio o el que se suspende.
  dosis: "10 mg cada 12 horas" o null. farmacoAnterior y dosisAnterior: solo en un cambio (si cambia solo la dosis, farmacoAnterior es el mismo fármaco).
  fecha: AAAA-MM-DD desde cuándo rige; null si rige desde la consulta ("desde hoy"). motivo: por qué, si lo dijo, o null.
paraclinica: lista de resultados de estudios que dictó la médica (vacía si no hay). Cada uno:
  estudio: nombre corto y uniforme ("HbA1c", "Creatinina", "Hemoglobina"). valor: el número sin separador de miles ("7,2", "250000") o el resultado en texto ("negativo").
  unidad: o null. fecha: AAAA-MM-DD del estudio; null si no la dijo.
No pongas en medicacion lo que el paciente ya tomaba sin cambios.`;

// AAAA-MM-DD de un día que existe (no "2026-13-45")
export const esFecha = (valor: string) => /^\d{4}-\d{2}-\d{2}$/.test(valor) && !isNaN(Date.parse(valor)) && new Date(valor).toISOString().startsWith(valor);
const texto = (valor: unknown) => (typeof valor === 'string' && valor.trim() ? valor.trim() : null);
const fechaO = (valor: unknown, porDefecto: string) => (typeof valor === 'string' && esFecha(valor) ? valor : porDefecto);
const lista = (valor: unknown) => (Array.isArray(valor) ? (valor as Record<string, unknown>[]) : []);

// "7,2" y "250.000" (punto de miles; un número con miles no empieza con 0, así "0.012" es decimal) van como número, al gráfico; "negativo" o "1-2" quedan como texto
export function valorDeEstudio(valor: string): number | string {
  const texto = valor.trim();
  const sinMiles = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(texto) ? texto.replaceAll('.', '') : texto;
  return /^-?\d+([.,]\d+)?$/.test(sinMiles) ? Number(sinMiles.replace(',', '.')) : texto;
}

// Sin fecha, rige desde la fecha de la consulta (AAAA-MM-DD)
export function eventosDesdeRespuesta(respuesta: Record<string, unknown>, fechaConsulta: string): Eventos {
  const medicacion = lista(respuesta['medicacion'])
    .filter((e) => TIPOS.includes(e['tipo'] as MovimientoMedicacion['tipo']) && texto(e['farmaco']))
    .map((e) => {
      const cambio = e['tipo'] === 'cambio';
      return {
        tipo: e['tipo'] as MovimientoMedicacion['tipo'],
        farmaco: texto(e['farmaco'])!,
        dosis: texto(e['dosis']),
        farmacoAnterior: cambio ? texto(e['farmacoAnterior']) : null,
        dosisAnterior: cambio ? texto(e['dosisAnterior']) : null,
        fecha: fechaO(e['fecha'], fechaConsulta),
        motivo: texto(e['motivo']),
      };
    });
  const paraclinica = lista(respuesta['paraclinica'])
    .filter((r) => texto(r['estudio']) && texto(r['valor']))
    .map((r) => ({ estudio: texto(r['estudio'])!, valor: texto(r['valor'])!, unidad: texto(r['unidad']), fecha: fechaO(r['fecha'], fechaConsulta) }));
  return { medicacion, paraclinica };
}

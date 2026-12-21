import { formatDate } from '@angular/common';
import { fechaLegible } from '../shared/fechas';
import { Anulacion, ConId, MovimientoMedicacion, ResultadoParaclinica } from '../shared/modelo';
import { normalizar } from '../shared/texto';

// Registros confirmados con su marca de anulado. Las anulaciones no se muestran: marcan el registro que anulan
export type ConAnulado<T> = ConId<T> & { anulado: boolean };

export function conAnulados<T extends { tipo: string }>(registros: ConId<T | Anulacion>[]): ConAnulado<T>[] {
  const anulados = new Set(registros.filter((r): r is ConId<Anulacion> => r.tipo === 'anulacion').map((r) => r.anulaId));
  return registros.filter((r): r is ConId<T> => r.tipo !== 'anulacion').map((r) => ({ ...r, anulado: anulados.has(r.id) }));
}

// Del más antiguo al más reciente, por la fecha desde la que rige (a igual fecha, en el orden en que se cargó)
export const porFecha = <T extends { fecha: string }>(registros: T[]) => [...registros].sort((a, b) => a.fecha.localeCompare(b.fecha));

export interface Vigente {
  farmaco: string;
  dosis: string | null;
  desde: string;
  motivo: string | null;
  consultaId: string;
}

// Medicación que regía en una fecha (AAAA-MM-DD): recorre los movimientos hasta esa fecha, sin los anulados
export function medicacionAl(movimientos: ConAnulado<MovimientoMedicacion>[], fecha: string): Vigente[] {
  const vigentes = new Map<string, Vigente>();
  for (const m of porFecha(movimientos.filter((m) => !m.anulado && m.fecha <= fecha))) {
    if (m.tipo !== 'inicio') vigentes.delete(normalizar(m.tipo === 'cambio' ? (m.farmacoAnterior ?? m.farmaco) : m.farmaco));
    if (m.tipo !== 'suspension') vigentes.set(normalizar(m.farmaco), { farmaco: m.farmaco, dosis: m.dosis, desde: m.fecha, motivo: m.motivo, consultaId: m.consultaId });
  }
  return [...vigentes.values()].sort((a, b) => a.farmaco.localeCompare(b.farmaco));
}

export function movimientoComoTexto(m: MovimientoMedicacion) {
  const con = (farmaco: string, dosis: string | null) => (dosis ? `${farmaco} ${dosis}` : farmaco);
  if (m.tipo === 'inicio') return `Inicio de ${con(m.farmaco, m.dosis)}`;
  if (m.tipo === 'suspension') return `Suspensión de ${m.farmaco}`;
  return `Cambio de ${con(m.farmacoAnterior ?? m.farmaco, m.dosisAnterior)} a ${con(m.farmaco, m.dosis)}`;
}

// Con coma decimal
export const valorLegible = (valor: number | string) => (typeof valor === 'number' ? String(valor).replace('.', ',') : valor);

export const resultadoComoTexto = (r: Pick<ResultadoParaclinica, 'estudio' | 'valor' | 'unidad'>) => `${r.estudio} ${valorLegible(r.valor)}${r.unidad ? ' ' + r.unidad : ''}`;

export interface Punto {
  fecha: string;
  valor: number;
}

// Valores numéricos por estudio, para los gráficos; sin los anulados. "HbA1c" y "Hba1c" van juntos, con el nombre del primero
export function series(resultados: ConAnulado<ResultadoParaclinica>[]) {
  const nombres = new Map<string, string>();
  const porEstudio = new Map<string, Punto[]>();
  for (const r of porFecha(resultados.filter((r) => !r.anulado && typeof r.valor === 'number'))) {
    const nombre = nombres.get(normalizar(r.estudio)) ?? r.estudio;
    nombres.set(normalizar(r.estudio), nombre);
    porEstudio.set(nombre, [...(porEstudio.get(nombre) ?? []), { fecha: r.fecha, valor: r.valor as number }]);
  }
  return porEstudio;
}

// Para la historia que va a la IA (chat del paciente): medicación a hoy, cambios y resultados, cada uno con la
// consulta de la que salió. Sin los anulados, así coincide con la pestaña Evolución
export function evolucionComoTexto(
  medicacion: ConAnulado<MovimientoMedicacion>[],
  paraclinica: ConAnulado<ResultadoParaclinica>[],
  fechasDeConsultas: Map<string, Date>,
  hoy: string,
) {
  const origen = (consultaId: string) => {
    const fecha = fechasDeConsultas.get(consultaId);
    return fecha ? ` (consulta del ${formatDate(fecha, 'dd/MM/yyyy', 'en-US')})` : '';
  };
  const vigentes = medicacionAl(medicacion, hoy).map((v) => `- ${v.farmaco}${v.dosis ? ' ' + v.dosis : ''}, desde ${fechaLegible(v.desde)}`);
  const cambios = porFecha(medicacion.filter((m) => !m.anulado)).map(
    (m) => `- ${fechaLegible(m.fecha)}: ${movimientoComoTexto(m)}${m.motivo ? `. Motivo: ${m.motivo}` : ''}${origen(m.consultaId)}`,
  );
  const resultados = porFecha(paraclinica.filter((r) => !r.anulado)).map((r) => `- ${fechaLegible(r.fecha)}: ${resultadoComoTexto(r)}${origen(r.consultaId)}`);
  return `Medicación actual (registrada por la médica):
${vigentes.join('\n') || '(ninguna)'}
Cambios de medicación, del más antiguo al más reciente:
${cambios.join('\n') || '(ninguno)'}
Resultados de paraclínica, del más antiguo al más reciente:
${resultados.join('\n') || '(ninguno)'}`;
}

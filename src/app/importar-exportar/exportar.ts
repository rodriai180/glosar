import { formatDate } from '@angular/common';
import { ConsultaConNotas } from '../pacientes/historia';
import { fechaNacimientoLegible } from '../shared/fechas';
import { MensajePaciente, Paciente } from '../shared/modelo';
import { Bloque } from './pdf';
import { seccionComoTexto } from '../consultas/secciones';

const dia = (fecha: Date) => formatDate(fecha, 'dd/MM/yyyy', 'en-US');

// Todo lo del paciente para el PDF: datos, notas de la médica en el chat general y cada consulta
// (más recientes primero, como en la ficha) con su informe o sus notas, y las notas posteriores.
// Las respuestas de la IA en el chat no van: salen de lo que ya está en la historia.
export function bloquesDelPaciente(
  paciente: Pick<Paciente, 'nombre' | 'documento' | 'fechaNacimiento' | 'telefono'>,
  consultas: ConsultaConNotas[],
  chatGeneral: MensajePaciente[],
  exportado: Date,
): Bloque[] {
  const nacimiento = fechaNacimientoLegible(paciente.fechaNacimiento) ?? 'sin dato';
  const bloques: Bloque[] = [
    { estilo: 'titulo', texto: paciente.nombre },
    { estilo: 'texto', texto: `Documento: ${paciente.documento}. Nacimiento: ${nacimiento}. Teléfono: ${paciente.telefono ?? 'sin dato'}.` },
    { estilo: 'secundario', texto: `Exportado de Glosar el ${formatDate(exportado, 'dd/MM/yyyy HH:mm', 'en-US')}` },
  ];
  const notasGenerales = chatGeneral.filter((m) => m.autor === 'medica');
  if (notasGenerales.length) {
    bloques.push({ estilo: 'subtitulo', texto: 'Notas generales' });
    for (const nota of notasGenerales) bloques.push({ estilo: 'texto', texto: `${dia(nota.creado.toDate())}: ${nota.texto}` });
  }
  bloques.push({ estilo: 'subtitulo', texto: 'Consultas' });
  if (!consultas.length) bloques.push({ estilo: 'secundario', texto: 'Sin consultas.' });
  for (const { consulta, notas } of consultas) {
    bloques.push({ estilo: 'subtitulo', texto: `${dia(consulta.fecha.toDate())} · ${consulta.tipo}` }, { estilo: 'texto', texto: `Motivo: ${consulta.motivo}` });
    if (consulta.informe) {
      bloques.push({ estilo: 'secundario', texto: `Informe (${consulta.informe.plantillaNombre})` });
      // Una sección por bloque; un informe de la v1 es un solo bloque de texto
      const textos = consulta.informe.secciones?.map(seccionComoTexto) ?? [consulta.informe.texto ?? ''];
      for (const texto of textos) bloques.push({ estilo: 'texto', texto });
    } else {
      const delDia = notas.filter((n) => !n.posterior).map((n) => `- ${n.texto}`);
      bloques.push(
        { estilo: 'secundario', texto: consulta.estado === 'abierta' ? 'Consulta abierta, todavía sin informe. Notas:' : 'Sin informe. Notas:' },
        { estilo: 'texto', texto: delDia.join('\n') || 'Sin notas.' },
      );
    }
    const posteriores = notas.filter((n) => n.posterior).map((n) => `- ${dia(n.creado.toDate())}: ${n.texto}`);
    if (posteriores.length) bloques.push({ estilo: 'secundario', texto: 'Notas posteriores' }, { estilo: 'texto', texto: posteriores.join('\n') });
  }
  return bloques;
}

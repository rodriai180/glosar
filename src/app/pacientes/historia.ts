import { formatDate } from '@angular/common';
import { edad } from '../shared/fechas';
import { Consulta, MensajeConsulta, MensajePaciente, Paciente } from '../shared/modelo';
import { normalizar } from '../shared/texto';
import { informeComoTexto } from '../consultas/secciones';

export interface ConsultaConNotas {
  consulta: Consulta;
  notas: MensajeConsulta[];
}

const fecha = (momento: Date) => formatDate(momento, 'dd/MM/yyyy', 'en-US');

// Historia del paciente en texto, para dársela a la IA como contexto. Cada consulta lleva su fecha;
// de las cerradas va el informe confirmado y de las abiertas las notas. Las notas posteriores van siempre.
// Del chat general van los mensajes de la médica (ahí anota cosas como alergias), no las respuestas de la IA.
// Sin nombre, documento ni fecha de nacimiento: va la edad (parte 23). evolucion: la medicación y la paraclínica en texto (parte 25)
export function historiaDelPaciente(
  paciente: Pick<Paciente, 'fechaNacimiento'>,
  consultas: ConsultaConNotas[],
  chatGeneral: MensajePaciente[] = [],
  hoy = new Date(),
  evolucion = '',
) {
  const anios = paciente.fechaNacimiento ? `${edad(paciente.fechaNacimiento, hoy)} años` : 'sin dato';
  const partes = consultas.map(({ consulta, notas }) => {
    const lineas = [`Consulta del ${fecha(consulta.fecha.toDate())} (${consulta.tipo}). Motivo: ${consulta.motivo}.`];
    if (consulta.informe) {
      lineas.push(`Informe:\n${informeComoTexto(consulta.informe)}`);
    } else {
      const delDia = notas.filter((nota) => !nota.posterior).map((nota) => `- ${nota.texto}`);
      const estado = consulta.estado === 'abierta' ? 'Consulta abierta, sin informe' : 'Sin informe';
      lineas.push(`${estado}. Notas:\n${delDia.join('\n') || '(sin notas)'}`);
    }
    const posteriores = notas.filter((nota) => nota.posterior).map((nota) => `- (${fecha(nota.creado.toDate())}) ${nota.texto}`);
    if (posteriores.length) lineas.push(`Notas posteriores al cierre:\n${posteriores.join('\n')}`);
    return lineas.join('\n');
  });
  const generales = chatGeneral.filter((mensaje) => mensaje.autor === 'medica').map((mensaje) => `- (${fecha(mensaje.creado.toDate())}) ${mensaje.texto}`);
  return `Paciente: [PACIENTE]. Edad: ${anios}.
Mensajes de la médica en el chat general del paciente (notas o preguntas):
${generales.join('\n') || '(ninguno)'}${evolucion && `\n\n${evolucion}`}

Consultas, de la más reciente a la más antigua:

${partes.join('\n\n') || '(sin consultas)'}`;
}

// "resumime este paciente", "hacé un resumen", "resumen de la historia"...
export function pideResumen(texto: string) {
  return /\bresum/.test(normalizar(texto));
}

// Preguntas: con signos de pregunta o empezando con una palabra interrogativa. Las notas no gastan una llamada a la IA
const INTERROGATIVAS = ['que', 'cual', 'cuales', 'cuando', 'cuanto', 'cuanta', 'cuantos', 'cuantas', 'como', 'donde', 'quien', 'quienes', 'por que'];
export function esPregunta(texto: string) {
  const normalizado = normalizar(texto).trim();
  return /[?¿]/.test(texto) || INTERROGATIVAS.some((palabra) => normalizado.startsWith(palabra + ' '));
}

export function pedidoDePregunta(historia: string, pregunta: string) {
  return `Respondé la pregunta de la médica sobre este paciente.
- Respondé solo con lo que está en la historia, con las fechas de las consultas cuando sirvan.
- Si la respuesta usa la medicación o la paraclínica, citá la fecha y la consulta de la que salió el dato.
- Si la historia no tiene el dato, decí que no hay información sobre eso en la historia. No supongas nada.
- No agregues diagnósticos, tratamientos ni interpretaciones propias.
- Respuesta breve, en texto plano, sin markdown.

Pregunta: ${pregunta}

${historia}`;
}

export function pedidoDeResumen(historia: string) {
  return `Resumí la historia de este paciente para la médica.
- Mencioná cada consulta con su fecha y lo más importante de su informe o sus notas.
- Incluí las notas del chat general que importen para atenderlo, como alergias o antecedentes.
- Usá solo lo que está en la historia. No agregues diagnósticos, tratamientos ni interpretaciones propias.
- Texto plano, sin markdown: sin asteriscos, sin numerales y sin títulos.

${historia}`;
}

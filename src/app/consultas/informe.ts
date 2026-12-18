import { formatDate } from '@angular/common';
import { Consulta, MensajeConsulta } from '../shared/modelo';

const fecha = (momento: Date) => formatDate(momento, 'dd/MM/yyyy HH:mm', 'en-US');
const hora = (momento: Date) => formatDate(momento, 'HH:mm', 'en-US');

// Pedido a la IA para armar el informe con las secciones de la plantilla y las notas de la consulta
export function pedidoDeInforme(consulta: Pick<Consulta, 'fecha' | 'tipo' | 'motivo'>, mensajes: MensajeConsulta[], secciones: string) {
  const notas = mensajes
    .filter((mensaje) => !mensaje.posterior)
    .map((mensaje) => `- (${hora(mensaje.creado.toDate())}) ${mensaje.texto}`)
    .join('\n');
  return `Armá el informe de esta consulta con estas secciones, en este orden:
${secciones}

Reglas:
- Usá solo lo que la médica dijo o escribió en las notas. No inventes datos.
- No agregues diagnósticos, tratamientos ni interpretaciones que la médica no haya indicado.
- Si una sección no tiene información, escribí "Sin datos".
- No dejes afuera nada de lo que dijo la médica: lo que no entre en ninguna sección va al final, en "Otros datos:".
- Texto plano, sin markdown.

Consulta: ${consulta.tipo} del ${fecha(consulta.fecha.toDate())}. Motivo: ${consulta.motivo}.
Notas de la consulta, en orden:
${notas || '(sin notas)'}`;
}

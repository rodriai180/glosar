import { formatDate } from '@angular/common';
import { Consulta, MensajeConsulta, Seccion } from '../shared/modelo';
import { instruccionesDeInforme } from './secciones';

const fecha = (momento: Date) => formatDate(momento, 'dd/MM/yyyy HH:mm', 'en-US');
const hora = (momento: Date) => formatDate(momento, 'HH:mm', 'en-US');

// Pedido a la IA para completar el informe con las secciones de la plantilla y las notas de la consulta (respuesta en JSON)
export function pedidoDeInforme(consulta: Pick<Consulta, 'fecha' | 'tipo' | 'motivo'>, mensajes: MensajeConsulta[], secciones: Seccion[]) {
  const notas = mensajes
    .filter((mensaje) => !mensaje.posterior)
    .map((mensaje) => `- (${hora(mensaje.creado.toDate())}) ${mensaje.texto}`)
    .join('\n');
  return `${instruccionesDeInforme(secciones)}

Consulta: ${consulta.tipo} del ${fecha(consulta.fecha.toDate())}. Motivo: ${consulta.motivo}.
Notas de la consulta, en orden:
${notas || '(sin notas)'}`;
}

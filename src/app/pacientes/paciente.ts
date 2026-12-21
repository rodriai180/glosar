import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConsultasService } from '../consultas/consultas.service';
import { EvolucionPaciente } from '../evolucion/evolucion-paciente';
import { ErrorIa, IaService } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { Chat } from '../shared/chat';
import { fechaNacimientoLegible } from '../shared/fechas';
import { Ficha } from './ficha';
import { seudonimosDe } from '../shared/seudonimos';
import { sinMarkdown } from '../shared/texto';
import { esPregunta, pedidoDePregunta, pedidoDeResumen, pideResumen } from './historia';
import { HistoriaService } from './historia.service';
import { PacientesService } from './pacientes.service';

// El paciente como proyecto: sus consultas, su chat general, su ficha y su evolución (medicación y paraclínica)
@Component({
  selector: 'app-paciente',
  imports: [Chat, DatePipe, EvolucionPaciente, Ficha, RouterLink],
  templateUrl: './paciente.html',
  styleUrl: './paciente.scss',
})
export class PaginaPaciente {
  private readonly pacientes = inject(PacientesService);
  private readonly consultasService = inject(ConsultasService);
  private readonly historia = inject(HistoriaService);
  private readonly ia = inject(IaService);

  readonly pacienteId = input.required<string>();

  protected readonly pestana = signal<'consultas' | 'chat' | 'ficha' | 'evolucion'>('consultas');
  protected readonly paciente = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.paciente(params) });
  protected readonly consultas = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.consultasService.consultas(params) });
  protected readonly mensajes = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.mensajes(params) });
  protected readonly aviso = signal('');

  constructor() {
    const registro = inject(RegistroService);
    effect(() => void registro.registrar('ver', 'paciente', this.pacienteId(), this.pacienteId()));
  }

  protected readonly fechaNacimiento = computed(() => fechaNacimientoLegible(this.paciente.value()?.fechaNacimiento));

  // Si la médica pide un resumen o hace una pregunta, la IA responde con la historia guardada y lo deja en el chat.
  // Las notas (sin pregunta) solo se guardan.
  protected async enviarMensaje(texto: string) {
    const pacienteId = this.pacienteId();
    this.aviso.set('');
    await this.pacientes.enviarMensaje(pacienteId, texto);
    const resumen = pideResumen(texto);
    if (!resumen && !esPregunta(texto)) return;
    this.aviso.set(resumen ? 'La IA está preparando el resumen...' : 'La IA está respondiendo...');
    try {
      const historia = await this.historia.historia(pacienteId);
      const pedido = resumen ? pedidoDeResumen(historia) : pedidoDePregunta(historia, texto);
      const respuesta = await this.ia.preguntar(pedido, seudonimosDe(this.paciente.value()!));
      await this.pacientes.enviarMensaje(pacienteId, sinMarkdown(respuesta), 'ia');
      this.aviso.set('');
    } catch (error) {
      console.error(error);
      this.aviso.set(error instanceof ErrorIa ? error.message : 'No se pudo obtener la respuesta. Probá de nuevo.');
    }
  }
}

import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConsultasService } from '../consultas/consultas.service';
import { ErrorIa, IaService } from '../ia/ia.service';
import { Chat } from '../shared/chat';
import { Ficha } from './ficha';
import { pedidoDeResumen, pideResumen, sinMarkdown } from './historia';
import { HistoriaService } from './historia.service';
import { PacientesService } from './pacientes.service';

// El paciente como proyecto: sus consultas, su chat general y su ficha
@Component({
  selector: 'app-paciente',
  imports: [Chat, DatePipe, Ficha, RouterLink],
  templateUrl: './paciente.html',
  styleUrl: './paciente.scss',
})
export class PaginaPaciente {
  private readonly pacientes = inject(PacientesService);
  private readonly consultasService = inject(ConsultasService);
  private readonly historia = inject(HistoriaService);
  private readonly ia = inject(IaService);

  readonly pacienteId = input.required<string>();

  protected readonly pestana = signal<'consultas' | 'chat' | 'ficha'>('consultas');
  protected readonly paciente = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.paciente(params) });
  protected readonly consultas = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.consultasService.consultas(params) });
  protected readonly mensajes = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.mensajes(params) });
  protected readonly aviso = signal('');

  // AAAA-MM-DD a DD/MM/AAAA, sin pasar por Date para no correr el día por la zona horaria
  protected readonly fechaNacimiento = computed(() => this.paciente.value()?.fechaNacimiento?.split('-').reverse().join('/'));

  // Si la médica pide un resumen, la IA lo arma con la historia guardada y lo deja en el chat
  protected async enviarMensaje(texto: string) {
    const pacienteId = this.pacienteId();
    this.aviso.set('');
    await this.pacientes.enviarMensaje(pacienteId, texto);
    if (!pideResumen(texto)) return;
    this.aviso.set('La IA está preparando el resumen...');
    try {
      const respuesta = await this.ia.preguntar(pedidoDeResumen(await this.historia.historia(pacienteId)));
      await this.pacientes.enviarMensaje(pacienteId, sinMarkdown(respuesta), 'ia');
      this.aviso.set('');
    } catch (error) {
      this.aviso.set(error instanceof ErrorIa ? error.message : 'No se pudo armar el resumen. Probá de nuevo.');
    }
  }
}

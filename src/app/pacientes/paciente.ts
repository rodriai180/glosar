import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConsultasService } from '../consultas/consultas.service';
import { Chat } from '../shared/chat';
import { Ficha } from './ficha';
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

  readonly pacienteId = input.required<string>();

  protected readonly pestana = signal<'consultas' | 'chat' | 'ficha'>('consultas');
  protected readonly paciente = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.paciente(params) });
  protected readonly consultas = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.consultasService.consultas(params) });
  protected readonly mensajes = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.mensajes(params) });

  // AAAA-MM-DD a DD/MM/AAAA, sin pasar por Date para no correr el día por la zona horaria
  protected readonly fechaNacimiento = computed(() => this.paciente.value()?.fechaNacimiento?.split('-').reverse().join('/'));

  protected enviarMensaje(texto: string) {
    this.pacientes.enviarMensaje(this.pacienteId(), texto);
  }
}

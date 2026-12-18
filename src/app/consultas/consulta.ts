import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Chat } from '../shared/chat';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { ConsultasService } from './consultas.service';

// Chat de una consulta. Abierta: mensajes y cierre. Cerrada: solo notas posteriores.
@Component({
  selector: 'app-consulta',
  imports: [Chat, DatePipe, NotaDeVoz, RouterLink],
  template: `
    <main class="pagina">
      <a [routerLink]="['/pacientes', pacienteId()]">Volver al paciente</a>
      @if (consulta.value(); as c) {
        <div class="encabezado">
          <h1>{{ c.tipo }} · {{ c.fecha.toDate() | date: 'dd/MM/yyyy HH:mm' }}</h1>
          @if (!cerrada()) {
            <button class="boton-secundario" type="button" (click)="cerrar()">Cerrar consulta</button>
          }
        </div>
        <p class="secundario">{{ c.motivo }}</p>
        @if (cerrada()) {
          <p class="secundario" role="status">
            Consulta cerrada el {{ c.cerrada?.toDate() | date: 'dd/MM/yyyy HH:mm' }}. Solo se pueden agregar notas posteriores.
          </p>
        }
        <app-chat
          [mensajes]="mensajes.value() ?? []"
          [placeholder]="cerrada() ? 'Agregá una nota posterior' : 'Escribí una nota de la consulta'"
          (enviar)="enviar($event)"
        >
          <app-nota-de-voz (transcripta)="enviar($event, 'voz')" />
        </app-chat>
      } @else {
        <p class="secundario">Cargando...</p>
      }
    </main>
  `,
})
export class PaginaConsulta {
  private readonly consultas = inject(ConsultasService);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();

  private readonly ids = computed(() => ({ pacienteId: this.pacienteId(), consultaId: this.consultaId() }));
  protected readonly consulta = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.consulta(params.pacienteId, params.consultaId) });
  protected readonly mensajes = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.mensajes(params.pacienteId, params.consultaId) });
  protected readonly cerrada = computed(() => this.consulta.value()?.estado === 'cerrada');

  protected enviar(texto: string, origen: 'texto' | 'voz' = 'texto') {
    this.consultas.enviarMensaje(this.pacienteId(), this.consultaId(), texto, this.cerrada(), origen);
  }

  protected cerrar() {
    if (confirm('¿Cerrar la consulta? Después solo se van a poder agregar notas posteriores.')) {
      this.consultas.cerrar(this.pacienteId(), this.consultaId());
    }
  }
}

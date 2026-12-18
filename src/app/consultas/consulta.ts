import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { NotaTranscripta } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { Chat } from '../shared/chat';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { ConsultasService } from './consultas.service';

// Chat de una consulta. Abierta: mensajes y cierre. Cerrada: el informe y solo notas posteriores.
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
            <a class="boton-secundario" routerLink="cerrar">Cerrar consulta</a>
          }
        </div>
        <p class="secundario">{{ c.motivo }}</p>
        @if (cerrada()) {
          <p class="secundario" role="status">
            Consulta cerrada el {{ c.cerrada?.toDate() | date: 'dd/MM/yyyy HH:mm' }}. Solo se pueden agregar notas posteriores.
          </p>
          @if (c.informe; as informe) {
            <section class="informe">
              <h2>Informe</h2>
              <p class="secundario">{{ informe.plantillaNombre }}</p>
              <p class="texto">{{ informe.texto }}</p>
            </section>
          }
        }
        <app-chat
          [mensajes]="mensajes.value() ?? []"
          [placeholder]="cerrada() ? 'Agregá una nota posterior' : 'Escribí una nota de la consulta'"
          (enviar)="enviar($event)"
        >
          <app-nota-de-voz (transcripta)="notaDeVoz($event)" />
        </app-chat>
      } @else {
        <p class="secundario">Cargando...</p>
      }
    </main>
  `,
  styles: `
    .informe {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    .texto {
      white-space: pre-wrap;
    }
  `,
})
export class PaginaConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly router = inject(Router);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();

  private readonly ids = computed(() => ({ pacienteId: this.pacienteId(), consultaId: this.consultaId() }));
  protected readonly consulta = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.consulta(params.pacienteId, params.consultaId) });
  protected readonly mensajes = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.mensajes(params.pacienteId, params.consultaId) });
  protected readonly cerrada = computed(() => this.consulta.value()?.estado === 'cerrada');

  constructor() {
    const registro = inject(RegistroService);
    effect(() => void registro.registrar('ver', 'consulta', this.ids().consultaId, this.ids().pacienteId));
  }

  protected enviar(texto: string, origen: 'texto' | 'voz' = 'texto') {
    return this.consultas.enviarMensaje(this.pacienteId(), this.consultaId(), texto, this.cerrada(), origen);
  }

  // Si la médica pidió cerrar ("terminó la consulta, guardala y generá el informe"), se guarda lo dictado
  // y se abre la revisión con el informe ya generado. En una consulta cerrada el pedido no aplica.
  protected async notaDeVoz({ texto, cerrar }: NotaTranscripta) {
    if (texto) await this.enviar(texto, 'voz');
    if (cerrar && !this.cerrada()) {
      await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', this.consultaId(), 'cerrar'], { queryParams: { generar: 1 } });
    }
  }
}

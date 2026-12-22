import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Adjuntar } from '../adjuntos/adjuntar';
import { Sugerencias } from '../guias/sugerencias';
import { Faltantes as FaltantesDictados, NotaTranscripta } from '../ia/ia.service';
import { PLANTILLA_SIN_TIPO } from '../plantillas/tipos';
import { RegistroService } from '../registro/registro.service';
import { Barra } from '../shared/barra';
import { Chat } from '../shared/chat';
import { MensajeConsulta } from '../shared/modelo';
import { Volver } from '../shared/volver';
import { EnVivo } from '../voz/en-vivo';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { ConsultasService } from './consultas.service';
import { Faltantes } from './faltantes';
import { Pendientes } from './pendientes';
import { PendientesService } from './pendientes.service';
import { VistaInforme } from './vista-informe';

// Chat de una consulta. Abierta: mensajes, secciones que faltan, pendientes y cierre. Cerrada: el informe y solo notas posteriores.
@Component({
  selector: 'app-consulta',
  imports: [Adjuntar, Chat, DatePipe, EnVivo, Faltantes, NotaDeVoz, Pendientes, RouterLink, Sugerencias, VistaInforme, Volver],
  template: `
    <main class="pagina">
      @if (!enVivo()) {
        <app-volver [a]="['/pacientes', pacienteId()]" texto="Volver al paciente" />
      }
      @if (consulta.value(); as c) {
        <div class="encabezado">
          <h1>{{ c.tipo }} · {{ c.fecha.toDate() | date: 'dd/MM/yyyy HH:mm' }}</h1>
          @if (enVivo()) {
            <span class="secundario">Terminá la grabación en vivo para cerrar</span>
          } @else if (!cerrada()) {
            <a class="boton-secundario" routerLink="cerrar">Cerrar consulta</a>
          }
        </div>
        <p class="secundario">{{ c.tipoHistoria ? c.tipoHistoria + ' · ' : '' }}{{ c.motivo }}</p>
        @if (cerrada()) {
          <p class="secundario" role="status">
            Consulta cerrada el {{ c.cerrada?.toDate() | date: 'dd/MM/yyyy HH:mm' }}. Solo se pueden agregar notas posteriores.
          </p>
          @if (c.informe; as informe) {
            <section class="informe">
              <h2>Informe</h2>
              <app-vista-informe [informe]="informe" />
            </section>
          }
        }
        @if (!cerrada()) {
          <app-faltantes [secciones]="titulos()" [cubiertas]="c.seccionesCubiertas ?? []" (cambiar)="marcar([$event.titulo], $event.cubierta)" />
        }
        <app-pendientes [pacienteId]="pacienteId()" [consultaId]="consultaId()" [abierta]="!cerrada()" />
        @if (!cerrada()) {
          <app-en-vivo [pacienteId]="pacienteId()" [secciones]="plantilla().secciones" (transcripto)="enviar($event, 'vivo')" (faltantes)="guardarFaltantes($event)" (activa)="enVivo.set($event)" />
          <details class="adjuntar">
            <summary>Adjuntar estudio (foto o PDF)</summary>
            <app-adjuntar [pacienteId]="pacienteId()" [consultaId]="consultaId()" />
          </details>
          <details class="adjuntar">
            <summary>Sugerencias según las guías</summary>
            <app-sugerencias [pacienteId]="pacienteId()" [consulta]="textoConsulta()" />
          </details>
        }
        <app-chat
          [mensajes]="mensajes.value() ?? []"
          [placeholder]="cerrada() ? 'Agregá una nota posterior' : 'Escribí una nota de la consulta'"
          [aviso]="aviso()"
          (enviar)="enviar($event)"
        >
          <app-nota-de-voz [secciones]="cerrada() ? [] : plantilla().secciones" (transcripta)="notaDeVoz($event)" />
        </app-chat>
      } @else {
        <p class="secundario">Cargando...</p>
      }
    </main>
  `,
  styles: `
    .adjuntar {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    .informe {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
  `,
})
export class PaginaConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly router = inject(Router);
  private readonly pendientes = inject(PendientesService);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();

  private readonly ids = computed(() => ({ pacienteId: this.pacienteId(), consultaId: this.consultaId() }));
  protected readonly consulta = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.consulta(params.pacienteId, params.consultaId) });
  protected readonly mensajes = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.mensajes(params.pacienteId, params.consultaId) });
  protected readonly cerrada = computed(() => this.consulta.value()?.estado === 'cerrada');
  // Las consultas de la v1 no tienen plantilla copiada
  protected readonly plantilla = computed(() => this.consulta.value()?.plantilla ?? PLANTILLA_SIN_TIPO);
  protected readonly titulos = computed(() => this.plantilla().secciones.map((s) => s.titulo));
  protected readonly textoConsulta = computed(() => [this.consulta.value()?.motivo, ...(this.mensajes.value() ?? []).map((m) => m.texto)].join('\n'));
  protected readonly aviso = signal('');
  // Con la grabación en vivo en curso no se cierra ni se vuelve al paciente: salir de la página perdería lo último grabado
  protected readonly enVivo = signal(false);

  constructor() {
    // En la consulta abierta manda la grabación: sin barra de navegación (también mientras carga, para que no salte)
    inject(Barra).ocultarMientras(() => !this.cerrada());
    const registro = inject(RegistroService);
    effect(() => void registro.registrar('ver', 'consulta', this.ids().consultaId, this.ids().pacienteId));
  }

  protected enviar(texto: string, origen: MensajeConsulta['origen'] = 'texto') {
    return this.consultas.enviarMensaje(this.pacienteId(), this.consultaId(), texto, this.cerrada(), origen);
  }

  // Secciones cubiertas y pendientes que salen del dictado (nota de voz o modo en vivo)
  protected async guardarFaltantes({ secciones, pendientes }: FaltantesDictados) {
    try {
      if (secciones.length && !this.cerrada()) await this.marcar(secciones);
      for (const pendiente of pendientes) await this.pendientes.crear(this.pacienteId(), this.consultaId(), pendiente, 'ia');
    } catch (error) {
      console.error(error);
      this.aviso.set('La nota se guardó, pero no las secciones cubiertas o los pendientes del dictado.');
    }
  }

  protected marcar(titulos: string[], cubiertas = true) {
    return this.consultas.marcarSecciones(this.pacienteId(), this.consultaId(), titulos, cubiertas);
  }

  // Lo dictado se guarda; en la misma transcripción vienen las secciones cubiertas y los pendientes (consulta abierta).
  // Si la médica pidió cerrar ("terminó la consulta, guardala y generá el informe"), se abre la revisión con el informe
  // ya generado. En una consulta cerrada el pedido no aplica.
  protected async notaDeVoz({ texto, cerrar, ...faltantes }: NotaTranscripta) {
    this.aviso.set('');
    if (texto) await this.enviar(texto, 'voz');
    await this.guardarFaltantes(faltantes);
    if (cerrar && this.enVivo()) this.aviso.set('Terminá la grabación en vivo para cerrar la consulta.');
    else if (cerrar && !this.cerrada()) {
      await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', this.consultaId(), 'cerrar'], { queryParams: { generar: 1 } });
    }
  }
}

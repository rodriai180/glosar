import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ErrorIa, IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLA_POR_DEFECTO, PlantillasService } from '../plantillas/plantillas.service';
import { ConsultasService } from './consultas.service';
import { pedidoDeInforme } from './informe';

// Cierre de una consulta: elegir plantilla, generar el informe con la IA, revisarlo y confirmarlo.
// Nada se guarda hasta que la médica confirma.
@Component({
  selector: 'app-cerrar-consulta',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="pagina">
      <a [routerLink]="volver()">Volver a la consulta</a>
      <h1>Cerrar consulta</h1>
      @if (consulta.value()?.estado === 'cerrada') {
        <p class="secundario" role="status">Esta consulta ya está cerrada.</p>
      } @else {
        <div class="formulario">
          <label>
            Plantilla
            <select name="plantilla" [ngModel]="plantillaId()" (ngModelChange)="plantillaId.set($event)" [disabled]="estado() === 'generando'">
              @for (plantilla of plantillas(); track plantilla.id) {
                <option [value]="plantilla.id">{{ plantilla.nombre }}</option>
              }
            </select>
          </label>
          <button class="boton-secundario" type="button" [disabled]="!listo() || estado() === 'generando'" (click)="generar()">
            {{ estado() === 'generando' ? 'Generando informe...' : informe() ? 'Generar de nuevo' : 'Generar informe' }}
          </button>
          @if (informe() || estado() === 'revisando') {
            <label>
              Informe (revisalo y corregí lo que haga falta)
              <textarea name="informe" rows="16" [ngModel]="informe()" (ngModelChange)="informe.set($event)"></textarea>
            </label>
            <button class="boton" type="button" [disabled]="!informe().trim() || estado() === 'guardando'" (click)="confirmar()">
              Confirmar y cerrar
            </button>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
        </div>
      }
    </main>
  `,
})
export class CerrarConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly plantillasService = inject(PlantillasService);
  private readonly ia = inject(IaService);
  private readonly pacientes = inject(PacientesService);
  private readonly router = inject(Router);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();
  // ?generar=1 cuando la médica pidió el cierre por voz: el informe se genera sin tocar nada
  readonly generarAlEntrar = input<string>(undefined, { alias: 'generar' });

  private readonly ids = computed(() => ({ pacienteId: this.pacienteId(), consultaId: this.consultaId() }));
  protected readonly consulta = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.consulta(params.pacienteId, params.consultaId) });
  private readonly mensajes = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.mensajes(params.pacienteId, params.consultaId) });
  private readonly seudonimos = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.seudonimos(params) });
  protected readonly plantillas = toSignal(this.plantillasService.plantillas());
  private readonly predeterminada = toSignal(this.plantillasService.predeterminada());

  protected readonly plantillaId = linkedSignal(() => this.predeterminada() ?? PLANTILLA_POR_DEFECTO.id);
  protected readonly informe = signal('');
  protected readonly estado = signal<'eligiendo' | 'generando' | 'revisando' | 'guardando'>('eligiendo');
  protected readonly error = signal('');
  protected readonly volver = computed(() => ['/pacientes', this.pacienteId(), 'consultas', this.consultaId()]);
  protected readonly listo = computed(() => !!this.consulta.value() && !!this.mensajes.value() && !!this.seudonimos.value() && !!this.plantillas() && !!this.predeterminada());

  private generadoAlEntrar = false;

  constructor() {
    effect(() => {
      if (this.generarAlEntrar() && this.listo() && !this.generadoAlEntrar && this.consulta.value()?.estado === 'abierta') {
        this.generadoAlEntrar = true;
        untracked(() => this.generar());
      }
    });
  }

  private plantilla() {
    // Si la predeterminada se borró, se usa la de por defecto
    return this.plantillas()!.find((plantilla) => plantilla.id === this.plantillaId()) ?? PLANTILLA_POR_DEFECTO;
  }

  protected async generar() {
    this.estado.set('generando');
    this.error.set('');
    try {
      const pedido = pedidoDeInforme(this.consulta.value()!, this.mensajes.value()!, this.plantilla().contenido);
      this.informe.set((await this.ia.preguntar(pedido, this.seudonimos.value()!)).trim());
      this.estado.set('revisando');
    } catch (error) {
      console.error(error);
      this.error.set(error instanceof ErrorIa ? error.message : 'No se pudo generar el informe.');
      this.estado.set(this.informe() ? 'revisando' : 'eligiendo');
    }
  }

  protected async confirmar() {
    this.estado.set('guardando');
    this.error.set('');
    const plantilla = this.plantilla();
    try {
      await this.consultas.cerrar(this.pacienteId(), this.consultaId(), {
        texto: this.informe().trim(),
        plantillaId: plantilla.id === PLANTILLA_POR_DEFECTO.id ? null : plantilla.id,
        plantillaNombre: plantilla.nombre,
      });
      await this.router.navigate(this.volver());
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo guardar el informe. Probá de nuevo.');
      this.estado.set('revisando');
    }
  }
}

import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NoCargo } from '../shared/no-cargo';
import { PendientesService } from './pendientes.service';

// Pendientes en la consulta: los de consultas anteriores (solo si está abierta), para marcarlos hechos o descartarlos,
// y los que quedan para la próxima, que la médica agrega o la IA saca del dictado
@Component({
  selector: 'app-pendientes',
  imports: [FormsModule, NoCargo],
  template: `
    @if (abierta() && anteriores().length) {
      <section class="pendientes">
        <h2>Pendientes de consultas anteriores</h2>
        <ul>
          @for (p of anteriores(); track p.id) {
            <li>
              <span>{{ p.texto }}</span>
              <button class="boton-secundario" type="button" (click)="cerrar(p.id, 'hecho')">Hecho</button>
              <button class="boton-secundario" type="button" (click)="cerrar(p.id, 'descartado')">Descartar</button>
            </li>
          }
        </ul>
      </section>
    }
    <details class="pendientes" [open]="paraLaProxima().length > 0">
      <summary>Para la próxima consulta ({{ paraLaProxima().length }})</summary>
      <ul>
        @for (p of paraLaProxima(); track p.id) {
          <li>
            <span>{{ p.texto }}{{ p.autor === 'ia' ? ' (del dictado)' : '' }}</span>
            <button class="boton-secundario" type="button" (click)="cerrar(p.id, 'descartado')">Descartar</button>
          </li>
        }
      </ul>
      <form (ngSubmit)="agregar()">
        <input name="texto" placeholder="Agregar pendiente" [(ngModel)]="texto" required />
        <button class="boton-secundario" type="submit" [disabled]="!texto().trim()">Agregar</button>
      </form>
    </details>
    @if (pendientes.error()) {
      <app-no-cargo texto="No se pudieron cargar los pendientes." [cargando]="pendientes.isLoading()" (reintentar)="pendientes.reload()" />
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    .pendientes {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    h2 {
      margin-top: 0;
      font-size: 1rem;
    }
    ul {
      padding: 0;
      list-style: none;
    }
    li,
    form {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      margin-bottom: 0.5rem;
    }
    li span {
      flex: 1;
    }
    /* Con la letra agrandada el botón baja, para que se lea lo que se escribe */
    form {
      flex-wrap: wrap;
    }
    input {
      flex: 1 1 11rem;
      min-width: 0;
    }
  `,
})
export class Pendientes {
  private readonly servicio = inject(PendientesService);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();
  readonly abierta = input.required<boolean>();

  protected readonly pendientes = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.servicio.pendientes(params) });
  // hasValue: la consulta lee la cantidad aun antes de que este componente tenga sus inputs
  private readonly abiertos = computed(() => (this.pendientes.hasValue() ? this.pendientes.value() : []).filter((p) => p.estado === 'pendiente'));
  protected readonly anteriores = computed(() => this.abiertos().filter((p) => p.consultaOrigenId !== this.consultaId()));
  protected readonly paraLaProxima = computed(() => this.abiertos().filter((p) => p.consultaOrigenId === this.consultaId()));
  // Para mostrar la cantidad en "Más opciones" de la consulta
  readonly cantidad = computed(() => this.abiertos().length);
  protected readonly texto = signal('');
  protected readonly error = signal('');

  protected async agregar() {
    this.error.set('');
    try {
      await this.servicio.crear(this.pacienteId(), this.consultaId(), this.texto().trim(), 'medica');
      this.texto.set('');
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo guardar el pendiente. Probá de nuevo.');
    }
  }

  protected async cerrar(pendienteId: string, estado: 'hecho' | 'descartado') {
    this.error.set('');
    try {
      await this.servicio.cerrar(this.pacienteId(), pendienteId, estado, this.consultaId());
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo actualizar el pendiente. Probá de nuevo.');
    }
  }
}

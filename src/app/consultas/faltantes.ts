import { Component, computed, input, output } from '@angular/core';

// Qué secciones de la plantilla faltan en la consulta. Queda fija arriba mientras la médica dicta (siempre a la vista)
// y cerrada, con las faltantes nombradas; abierta, se marcan o desmarcan tocándolas. Las marca también la transcripción
// de cada nota de voz
@Component({
  selector: 'app-faltantes',
  template: `
    <details class="faltantes">
      <summary [class.falta]="faltantes().length">{{ faltantes().length ? 'Faltan: ' + faltantes().join(', ') : 'Todas las secciones cubiertas' }}</summary>
      <ul>
        @for (s of estado(); track s.titulo) {
          <li>
            <button type="button" [class.falta]="!s.cubierta" [attr.aria-pressed]="s.cubierta" (click)="cambiar.emit({ titulo: s.titulo, cubierta: !s.cubierta })">
              {{ s.cubierta ? 'Cubierta' : 'Falta' }}: {{ s.titulo }}
            </button>
          </li>
        }
      </ul>
    </details>
  `,
  styles: `
    :host {
      display: block;
      position: sticky;
      top: var(--fijo-arriba);
      z-index: 1;
      padding-bottom: 1rem;
      background: var(--color-background);
    }
    .faltantes {
      padding: 0.75rem 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      padding: 0;
      margin: 0.75rem 0 0;
      list-style: none;
    }
    button {
      padding: 0.25rem 0.75rem;
      font: inherit;
      font-size: 0.875rem;
      color: var(--color-gray-text);
      background: none;
      border: 1px solid var(--color-border);
      border-radius: 1rem;
      cursor: pointer;
    }
    .falta {
      color: var(--color-aviso);
      border-color: var(--color-aviso);
      font-weight: 600;
    }
    summary.falta {
      font-weight: normal;
    }
  `,
})
export class Faltantes {
  readonly secciones = input.required<string[]>();
  readonly cubiertas = input.required<string[]>();
  readonly cambiar = output<{ titulo: string; cubierta: boolean }>();

  protected readonly estado = computed(() => this.secciones().map((titulo) => ({ titulo, cubierta: this.cubiertas().includes(titulo) })));
  protected readonly faltantes = computed(() => this.estado().filter((s) => !s.cubierta).map((s) => s.titulo));
}

import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Barra } from './barra';

// "Volver" de las pantallas internas: flecha y texto, arriba, con zona táctil de 44 px.
// Sin barra de navegación es la única salida: queda fijo arriba aunque la pantalla baje (el chat baja hasta el último mensaje)
@Component({
  selector: 'app-volver',
  imports: [RouterLink],
  host: { '[class.fijo]': 'barra.oculta()' },
  template: `<a [routerLink]="a()"><span aria-hidden="true">←</span> {{ texto() }}</a>`,
  styles: `
    /* Mismo lugar en todas las pantallas, fijo o no */
    :host {
      display: block;
      margin-top: -1rem;
    }
    :host(.fijo) {
      position: sticky;
      top: calc(env(safe-area-inset-top, 0px) + var(--banda));
      z-index: 5;
      margin: -1rem -1rem 0.5rem;
      padding: 0 1rem;
      background: var(--color-background);
      border-bottom: 1px solid var(--color-border);
    }
    a {
      display: flex;
      width: fit-content;
      align-items: center;
      gap: 0.5rem;
      min-height: 44px;
      padding-right: 0.5rem;
      font-weight: 600;
      text-decoration: none;
    }
    span {
      font-size: 1.25rem;
    }
  `,
})
export class Volver {
  protected readonly barra = inject(Barra);
  readonly a = input.required<string | unknown[]>();
  readonly texto = input.required<string>();
}

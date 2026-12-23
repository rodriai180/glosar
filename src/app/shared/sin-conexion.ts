import { Component, inject } from '@angular/core';
import { Conexion } from './conexion';

// Franja fija arriba en todas las pantallas mientras no hay conexión. Lo que se guarda sin señal queda en memoria
// y sale solo cuando vuelve, si la app sigue abierta. --banda (src/styles.scss) corre lo demás que va fijo arriba
@Component({
  selector: 'app-sin-conexion',
  template: `
    @if (!enLinea()) {
      <p class="sin-conexion" role="status">Sin conexión. Dejá la app abierta.</p>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .sin-conexion {
      position: sticky;
      top: env(safe-area-inset-top, 0px);
      z-index: 11;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 2rem;
      margin: 0;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--color-surface);
      background: var(--color-aviso);
    }
  `,
})
export class SinConexion {
  protected readonly enLinea = inject(Conexion).enLinea;
}

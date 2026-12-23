import { booleanAttribute, Component, input, output } from '@angular/core';

// Lo que se ve cuando una pantalla no pudo leer sus datos: qué pasó y cómo salir
@Component({
  selector: 'app-no-cargo',
  template: `
    <p class="error" role="alert">{{ texto() }} Revisá la conexión y probá de nuevo.</p>
    <button class="boton" type="button" [disabled]="cargando()" (click)="reintentar.emit()">{{ cargando() ? 'Cargando...' : 'Reintentar' }}</button>
  `,
})
export class NoCargo {
  readonly texto = input.required<string>();
  readonly cargando = input(false, { transform: booleanAttribute });
  readonly reintentar = output<void>();
}

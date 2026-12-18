import { Component, inject, signal } from '@angular/core';
import { IaService } from './ia.service';

// Pantalla temporal para probar la conexión con la IA (Parte 8)
@Component({
  template: `
    <main class="pagina">
      <h1>Prueba de IA</h1>
      <button class="boton" type="button" [disabled]="respuesta() === 'Preguntando...'" (click)="probar()">Preguntar 2+2</button>
      @if (respuesta()) {
        <p>{{ respuesta() }}</p>
      }
    </main>
  `,
})
export class PruebaIa {
  private readonly ia = inject(IaService);
  protected readonly respuesta = signal('');

  async probar() {
    this.respuesta.set('Preguntando...');
    try {
      this.respuesta.set(await this.ia.preguntar('¿Cuánto es 2+2? Respondé solo con el número.'));
    } catch (error) {
      this.respuesta.set(`Error: ${(error as Error).message}`);
    }
  }
}

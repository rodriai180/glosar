import { Component, inject, signal } from '@angular/core';
import { desenvolver, envolver, nuevaClave } from '../cifrado/cifrado';
import { Seudonimos } from '../shared/seudonimos';
import { IaService } from './ia.service';

// Pantalla temporal para probar la conexión con la IA (Parte 8) y medir el desbloqueo en el celular (Parte 22)
@Component({
  template: `
    <main class="pagina">
      <h1>Prueba de IA</h1>
      <button
        class="boton"
        type="button"
        [disabled]="respuesta() === 'Preguntando...'"
        (click)="probar()"
      >
        Preguntar 2+2
      </button>
      @if (respuesta()) {
        <p>{{ respuesta() }}</p>
      }
      <h2>Desbloqueo</h2>
      <button
        class="boton-secundario"
        type="button"
        [disabled]="medicion() === 'Midiendo...'"
        (click)="medir()"
      >
        Medir desbloqueo
      </button>
      @if (medicion()) {
        <p>{{ medicion() }}</p>
      }
    </main>
  `,
})
export class PruebaIa {
  private readonly ia = inject(IaService);
  protected readonly respuesta = signal('');
  protected readonly medicion = signal('');

  async probar() {
    this.respuesta.set('Preguntando...');
    try {
      this.respuesta.set(await this.ia.preguntar('¿Cuánto es 2+2? Respondé solo con el número.', new Seudonimos()));
    } catch (error) {
      this.respuesta.set(`Error: ${(error as Error).message}`);
    }
  }

  // Lo mismo que hace desbloquear (PBKDF2 con 600.000 iteraciones y abrir la clave), tres veces
  async medir() {
    this.medicion.set('Midiendo...');
    const envoltorio = await envolver(await nuevaClave(), 'frase de medición');
    const tiempos: number[] = [];
    for (let i = 0; i < 3; i++) {
      const inicio = performance.now();
      await desenvolver(envoltorio, 'frase de medición');
      tiempos.push(Math.round(performance.now() - inicio));
    }
    this.medicion.set(`Desbloqueo: ${tiempos.join(' ms, ')} ms`);
  }
}

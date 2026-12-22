import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';

// Barra de navegación: la ocultan las pantallas donde manda la grabación (consulta abierta y su cierre)
@Injectable({ providedIn: 'root' })
export class Barra {
  private readonly ocultar = signal(false);
  readonly oculta = this.ocultar.asReadonly();

  // Se llama al crear la pantalla (contexto de inyección): oculta la barra mientras se cumpla la condición
  // y la vuelve a mostrar al salir de la pantalla
  ocultarMientras(condicion: () => boolean) {
    effect(() => this.ocultar.set(condicion()));
    inject(DestroyRef).onDestroy(() => this.ocultar.set(false));
  }
}

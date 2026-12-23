import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { Burbuja } from './asistente/burbuja';
import { IndicadorUso } from './ia/indicador-uso';
import { SesionService } from './auth/sesion.service';
import { Navegacion } from './shared/navegacion';
import { NoCargo } from './shared/no-cargo';
import { SinConexion } from './shared/sin-conexion';

@Component({
  imports: [Burbuja, IndicadorUso, Navegacion, NoCargo, RouterOutlet, SinConexion],
  selector: 'app-root',
  host: { '(window:online)': 'reintentar()' },
  templateUrl: './app.html',
})
export class App {
  protected readonly sesion = inject(SesionService);
  private readonly router = inject(Router);
  // La pantalla que no se pudo abrir: sin señal fallan los guards (leen Firestore) y la descarga de la pantalla
  protected readonly noAbrio = signal('');

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((evento) => {
      if (evento instanceof NavigationError) this.noAbrio.set(evento.url);
      else if (evento instanceof NavigationEnd) this.noAbrio.set('');
    });
  }

  // Si vuelve a fallar, el aviso sigue ahí
  protected reintentar() {
    if (this.noAbrio()) this.router.navigateByUrl(this.noAbrio(), { onSameUrlNavigation: 'reload' }).catch((error) => console.error(error));
  }
}

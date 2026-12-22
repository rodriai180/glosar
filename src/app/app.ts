import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { IndicadorUso } from './ia/indicador-uso';
import { SesionService } from './auth/sesion.service';
import { Navegacion } from './shared/navegacion';

@Component({
  imports: [IndicadorUso, Navegacion, RouterOutlet],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  protected readonly sesion = inject(SesionService);
}

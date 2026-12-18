import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { IndicadorUso } from './ia/indicador-uso';
import { SesionService } from './auth/sesion.service';

@Component({
  imports: [IndicadorUso, RouterLink, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly sesion = inject(SesionService);
}

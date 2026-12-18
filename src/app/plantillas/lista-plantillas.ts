import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PlantillasService } from './plantillas.service';

// Plantillas de informe: la de por defecto y las propias
@Component({
  selector: 'app-lista-plantillas',
  imports: [RouterLink],
  template: `
    <main class="pagina">
      <a routerLink="/">Volver a pacientes</a>
      <div class="encabezado">
        <h1>Plantillas</h1>
        <a class="boton" routerLink="/plantillas/nueva">Nueva plantilla</a>
      </div>
      <p class="secundario">La predeterminada se propone al generar cada informe.</p>
      <ul class="lista">
        @for (plantilla of plantillas(); track plantilla.id) {
          <li>
            <a [routerLink]="['/plantillas', plantilla.id]">
              <strong>{{ plantilla.nombre }}</strong>
              @if (plantilla.id === predeterminada()) {
                <span class="secundario">Predeterminada</span>
              }
            </a>
          </li>
        }
      </ul>
    </main>
  `,
})
export class ListaPlantillas {
  private readonly servicio = inject(PlantillasService);
  protected readonly plantillas = toSignal(this.servicio.plantillas());
  protected readonly predeterminada = toSignal(this.servicio.predeterminada());
}

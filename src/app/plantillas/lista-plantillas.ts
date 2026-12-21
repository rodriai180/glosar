import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PlantillasService } from './plantillas.service';

// Plantillas de informe: las de los tipos de historia y las propias. Al abrir una consulta se propone la marcada para su tipo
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
      <p class="secundario">Al abrir una consulta se propone la plantilla marcada para su tipo de historia.</p>
      <ul class="lista">
        @for (plantilla of lista(); track plantilla.id) {
          <li>
            <a [routerLink]="['/plantillas', plantilla.id]">
              <strong>{{ plantilla.nombre }}</strong>
              <span class="secundario">{{ plantilla.tipoHistoria ?? 'Cualquier tipo de historia' }}{{ plantilla.propuesta ? ' · Se propone' : '' }}</span>
            </a>
          </li>
        }
      </ul>
    </main>
  `,
})
export class ListaPlantillas {
  private readonly servicio = inject(PlantillasService);
  private readonly plantillas = toSignal(this.servicio.plantillas());
  private readonly porTipo = toSignal(this.servicio.porTipo());

  protected readonly lista = computed(() =>
    (this.plantillas() ?? []).map((plantilla) => ({ ...plantilla, propuesta: !!plantilla.tipoHistoria && this.porTipo()?.[plantilla.tipoHistoria] === plantilla.id })),
  );
}

import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { NoCargo } from '../shared/no-cargo';
import { PlantillasService } from './plantillas.service';

// Plantillas de informe: las de los tipos de historia y las propias. Al abrir una consulta se propone la marcada para su tipo
@Component({
  selector: 'app-lista-plantillas',
  imports: [NoCargo, RouterLink],
  template: `
    <main class="pagina">
      <div class="encabezado">
        <h1>Plantillas de informe</h1>
        <a class="boton" routerLink="/plantillas/nueva">Nueva plantilla</a>
      </div>
      <p class="secundario">Las secciones que tiene cada informe. Cada tipo de historia usa una, y se puede cambiar.</p>
      @if (datos.error()) {
        <app-no-cargo texto="No se pudieron cargar las plantillas." [cargando]="datos.isLoading()" (reintentar)="datos.reload()" />
      } @else if (!datos.hasValue()) {
        <p class="secundario" role="status">Cargando...</p>
      }
      <ul class="lista">
        @for (plantilla of lista(); track plantilla.id) {
          <li>
            <a [routerLink]="['/plantillas', plantilla.id]">
              <strong>{{ plantilla.nombre }}</strong>
              <span class="secundario">{{ plantilla.propuesta ? 'Se usa en ' : '' }}{{ plantilla.tipoHistoria ?? 'Cualquier tipo de historia' }}</span>
            </a>
          </li>
        }
      </ul>
    </main>
  `,
})
export class ListaPlantillas {
  private readonly servicio = inject(PlantillasService);
  protected readonly datos = rxResource({ stream: () => combineLatest([this.servicio.plantillas(), this.servicio.porTipo()]) });

  protected readonly lista = computed(() => {
    if (!this.datos.hasValue()) return [];
    const [plantillas, porTipo] = this.datos.value();
    return plantillas.map((plantilla) => ({ ...plantilla, propuesta: !!plantilla.tipoHistoria && porTipo[plantilla.tipoHistoria] === plantilla.id }));
  });
}

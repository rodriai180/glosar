import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { PacientesService } from './pacientes.service';

// Pantalla de inicio: los pacientes de la médica
@Component({
  selector: 'app-lista-pacientes',
  imports: [RouterLink],
  template: `
    <main class="pagina">
      <div class="encabezado">
        <h1>Pacientes</h1>
        <a class="boton" routerLink="/pacientes/nuevo">Nuevo paciente</a>
      </div>
      @if (pacientes(); as lista) {
        <ul class="lista">
          @for (paciente of lista; track paciente.id) {
            <li>
              <a [routerLink]="['/pacientes', paciente.id]">
                <strong>{{ paciente.nombre }}</strong>
                <span class="secundario">{{ paciente.documento }}</span>
              </a>
            </li>
          } @empty {
            <li class="secundario">Todavía no hay pacientes.</li>
          }
        </ul>
      } @else {
        <p class="secundario">Cargando...</p>
      }
    </main>
  `,
})
export class ListaPacientes {
  protected readonly pacientes = toSignal(inject(PacientesService).pacientes());
}

import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { coincide } from './busqueda';
import { PacientesService } from './pacientes.service';

// Pantalla de inicio: los pacientes de la médica, con buscador por nombre o documento
@Component({
  selector: 'app-lista-pacientes',
  imports: [RouterLink],
  template: `
    <main class="pagina">
      <div class="encabezado">
        <h1>Pacientes</h1>
        <a class="boton" routerLink="/pacientes/nuevo">Nuevo paciente</a>
      </div>
      <p><a routerLink="/asistente">Asistente</a> · <a routerLink="/agenda">Agenda</a> · <a routerLink="/plantillas">Plantillas de informe</a> · <a routerLink="/guias">Guías clínicas</a> · <a routerLink="/importar">Importar paciente</a> · <a routerLink="/registro">Registro de accesos</a> · <a routerLink="/configuracion">Configuración</a></p>
      <input
        type="search"
        placeholder="Buscar por nombre o documento"
        aria-label="Buscar paciente"
        [value]="busqueda()"
        (input)="busqueda.set($any($event.target).value)"
      />
      @if (pacientes(); as todos) {
        <ul class="lista">
          @for (paciente of filtrados(); track paciente.id) {
            <li>
              <a [routerLink]="['/pacientes', paciente.id]">
                <strong>{{ paciente.nombre }}</strong>
                <span class="secundario">{{ paciente.documento }}</span>
              </a>
            </li>
          } @empty {
            <li class="secundario">{{ todos.length ? 'Sin resultados.' : 'Todavía no hay pacientes.' }}</li>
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
  protected readonly busqueda = signal('');
  protected readonly filtrados = computed(() => (this.pacientes() ?? []).filter((p) => coincide(p, this.busqueda())));
}

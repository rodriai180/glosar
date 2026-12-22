import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { coincide } from './busqueda';
import { PacientesService } from './pacientes.service';

// Lo escrito en el buscador, como dato del paciente nuevo: solo números y separadores es un documento.
// Va en el estado de la navegación, no en la URL (src/app/pacientes/nuevo-paciente.ts)
export function datosDeBusqueda(texto: string): { nombre: string } | { documento: string } {
  return /^[\d\s.\-]+$/.test(texto) ? { documento: texto } : { nombre: texto };
}

// Pantalla de inicio: los pacientes de la médica, con buscador por nombre o documento.
// Sin conexión, una lista vacía puede ser solo falta de datos: se avisa en lugar de decir que no hay pacientes.
@Component({
  selector: 'app-lista-pacientes',
  imports: [RouterLink],
  host: { '(window:online)': 'enLinea.set(true)', '(window:offline)': 'enLinea.set(false)' },
  template: `
    <main class="pagina">
      <div class="encabezado">
        <h1>Pacientes</h1>
        @if (estado() !== 'vacio') {
          <a class="boton" routerLink="/pacientes/nuevo">Nuevo paciente</a>
        }
      </div>
      @switch (estado()) {
        @case ('error') {
          <div class="estado" role="alert">
            <p>No se pudieron cargar los pacientes.</p>
            <button type="button" class="boton" (click)="pacientes.reload()">Reintentar</button>
          </div>
        }
        @case ('sin conexion') {
          <p class="estado" role="status">Sin conexión. Los pacientes aparecen cuando vuelva la señal.</p>
        }
        @case ('cargando') {
          <p class="estado secundario" role="status">Cargando pacientes...</p>
        }
        @case ('vacio') {
          <div class="estado">
            <p>Todavía no hay pacientes.</p>
            <a class="boton" routerLink="/pacientes/nuevo">Nuevo paciente</a>
            <a class="boton-secundario" routerLink="/importar">Importar paciente</a>
          </div>
        }
        @default {
          <div class="buscador" role="search">
            <input
              #campo
              type="search"
              placeholder="Buscar por nombre o documento"
              aria-label="Buscar paciente"
              [value]="busqueda()"
              (input)="busqueda.set($any($event.target).value)"
            />
            @if (busqueda()) {
              <button type="button" class="borrar" aria-label="Borrar búsqueda" (click)="borrar()">&times;</button>
            }
          </div>
          @if (!enLinea()) {
            <p class="aviso" role="status">Sin conexión: puede que falten los últimos cambios.</p>
          }
          <ul class="lista">
            @for (paciente of filtrados(); track paciente.id) {
              <li>
                <a [routerLink]="['/pacientes', paciente.id]">
                  <strong>{{ paciente.nombre }}</strong>
                  <span class="secundario">{{ paciente.documento }}</span>
                </a>
              </li>
            }
          </ul>
          @if (!filtrados().length) {
            <div class="estado">
              <p>No hay pacientes con ese nombre.</p>
              <a class="boton" routerLink="/pacientes/nuevo" [state]="datosNuevo()">Crear «{{ escrito() }}»</a>
            </div>
          }
        }
      }
    </main>
  `,
  styles: `
    // Queda a la vista al bajar por la lista
    .buscador {
      position: sticky;
      top: var(--fijo-arriba);
      z-index: 1;
      padding: 0.5rem 0;
      background: var(--color-background);
    }
    input {
      padding-right: 3rem;
    }
    input::-webkit-search-cancel-button {
      appearance: none;
    }
    .borrar {
      position: absolute;
      top: 50%;
      right: 0;
      width: 44px;
      height: 44px;
      transform: translateY(-50%);
      font: inherit;
      font-size: 1.5rem;
      line-height: 1;
      color: var(--color-gray-text);
      background: none;
      border: 0;
      cursor: pointer;
    }
    .lista strong {
      font-size: 1.125rem;
    }
    .estado {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin: 1.5rem 0;
    }
    .estado p {
      margin: 0;
    }
    .aviso {
      margin: 0.5rem 0 0;
      color: var(--color-aviso);
    }
  `,
})
export class ListaPacientes {
  private readonly servicio = inject(PacientesService);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  protected readonly pacientes = rxResource({ stream: () => this.servicio.pacientes() });
  protected readonly busqueda = signal('');
  protected readonly enLinea = signal(navigator.onLine);

  private readonly todos = computed(() => (this.pacientes.hasValue() ? this.pacientes.value() : []));
  protected readonly estado = computed(() => {
    if (this.pacientes.error()) return 'error';
    const cargados = this.pacientes.hasValue();
    if (!this.enLinea() && (!cargados || !this.todos().length)) return 'sin conexion';
    if (!cargados) return 'cargando';
    return this.todos().length ? 'lista' : 'vacio';
  });
  protected readonly filtrados = computed(() => this.todos().filter((p) => coincide(p, this.busqueda())));
  protected readonly escrito = computed(() => this.busqueda().trim());
  protected readonly datosNuevo = computed(() => datosDeBusqueda(this.escrito()));

  protected borrar() {
    this.busqueda.set('');
    this.campo()?.nativeElement.focus();
  }
}

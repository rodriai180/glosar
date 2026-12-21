import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { PacientesService } from '../pacientes/pacientes.service';
import { EntradaRegistro } from '../shared/modelo';
import { MAX_ENTRADAS, RegistroService } from './registro.service';

const VERBOS: Record<EntradaRegistro['accion'], string> = {
  ver: 'Abrió',
  crear: 'Creó',
  editar: 'Modificó',
  cerrar: 'Cerró',
  borrar: 'Borró',
  exportar: 'Exportó',
  importar: 'Importó',
};
const ENTIDADES: Record<EntradaRegistro['entidad'], string> = {
  paciente: 'el paciente',
  consulta: 'una consulta',
  cita: 'una cita',
  plantilla: 'una plantilla',
  clave: 'la clave de datos',
  medicacion: 'un registro de medicación',
  paraclinica: 'un resultado de paraclínica',
  adjunto: 'un adjunto',
  pendiente: 'un pendiente',
  guia: 'una guía clínica',
};

export const descripcion = (entrada: Pick<EntradaRegistro, 'accion' | 'entidad'>) => `${VERBOS[entrada.accion]} ${ENTIDADES[entrada.entidad]}`;

// Registro de accesos de la médica, de todos los pacientes o de uno (?paciente=id)
@Component({
  selector: 'app-registro',
  imports: [DatePipe, RouterLink],
  template: `
    <main class="pagina">
      <h1>Registro de accesos</h1>
      <select aria-label="Paciente" (change)="filtrar($any($event.target).value)">
        <option value="">Todos los pacientes</option>
        @for (p of pacientes(); track p.id) {
          <option [value]="p.id" [selected]="p.id === paciente()">{{ p.nombre }}</option>
        }
      </select>
      @if (entradas.value(); as entradas) {
        <ul class="registro">
          @for (entrada of entradas; track entrada.id) {
            <li>
              <span class="secundario">{{ entrada.fecha ? (entrada.fecha.toDate() | date: 'dd/MM/yyyy HH:mm') : 'Ahora' }}</span>
              <span>
                {{ entrada.usuarioId === uid ? 'Vos' : entrada.usuarioId }}: {{ descripcion(entrada) }}
                @if (entrada.pacienteId && nombres().get(entrada.pacienteId); as nombre) {
                  <a [routerLink]="['/pacientes', entrada.pacienteId]">{{ nombre }}</a>
                }
              </span>
            </li>
          } @empty {
            <li class="secundario">Todavía no hay movimientos.</li>
          }
        </ul>
        @if (entradas.length === maximo) {
          <p class="secundario">Se muestran los últimos {{ maximo }} movimientos.</p>
        }
      } @else {
        <p class="secundario">Cargando...</p>
      }
    </main>
  `,
  styles: `
    .registro {
      list-style: none;
      margin: 1rem 0;
      padding: 0;

      li {
        display: flex;
        flex-direction: column;
        padding: 0.5rem 0;
        border-bottom: 1px solid var(--color-border);
      }
    }
  `,
})
export class Registro {
  private readonly router = inject(Router);
  private readonly registro = inject(RegistroService);

  readonly paciente = input<string>();

  protected readonly uid = inject(Auth).currentUser?.uid;
  protected readonly maximo = MAX_ENTRADAS;
  protected readonly descripcion = descripcion;
  protected readonly pacientes = toSignal(inject(PacientesService).pacientes(), { initialValue: [] });
  protected readonly nombres = computed(() => new Map(this.pacientes().map((p) => [p.id, p.nombre])));
  protected readonly entradas = rxResource({ params: () => this.paciente() ?? '', stream: ({ params }) => this.registro.entradas(params || null) });

  protected filtrar(pacienteId: string) {
    void this.router.navigate([], { queryParams: { paciente: pacienteId || null } });
  }
}

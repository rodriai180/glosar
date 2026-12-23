import { DatePipe, formatDate } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { PacientesService } from '../pacientes/pacientes.service';
import { Conexion } from '../shared/conexion';
import { ConId, EntradaRegistro } from '../shared/modelo';
import { NoCargo } from '../shared/no-cargo';
import { MAX_ENTRADAS, RegistroService } from './registro.service';

// Lo que hizo la médica ("Abriste") y lo que hizo otra cuenta ("Abrió")
const VERBOS: Record<EntradaRegistro['accion'], [propia: string, ajena: string]> = {
  ver: ['Abriste', 'Abrió'],
  crear: ['Creaste', 'Creó'],
  editar: ['Modificaste', 'Modificó'],
  cerrar: ['Cerraste', 'Cerró'],
  borrar: ['Borraste', 'Borró'],
  exportar: ['Exportaste', 'Exportó'],
  importar: ['Importaste', 'Importó'],
};
const ENTIDADES: Record<EntradaRegistro['entidad'], string> = {
  paciente: 'el paciente',
  consulta: 'una consulta',
  cita: 'una cita',
  plantilla: 'una plantilla',
  clave: 'la protección de los datos',
  medicacion: 'un registro de medicación',
  paraclinica: 'un resultado de paraclínica',
  adjunto: 'un adjunto',
  pendiente: 'un pendiente',
  guia: 'una guía clínica',
};

export const descripcion = (entrada: Pick<EntradaRegistro, 'accion' | 'entidad' | 'usuarioId'>, uid?: string) =>
  entrada.usuarioId === uid ? `${VERBOS[entrada.accion][0]} ${ENTIDADES[entrada.entidad]}` : `${entrada.usuarioId}: ${VERBOS[entrada.accion][1]} ${ENTIDADES[entrada.entidad]}`;

// Registro de accesos de la médica, de todos los pacientes o de uno (?paciente=id)
@Component({
  selector: 'app-registro',
  imports: [DatePipe, NoCargo, RouterLink],
  template: `
    <main class="pagina">
      <h1>Registro de accesos</h1>
      <p class="secundario">Quién abrió o cambió cada historia, y cuándo. No se puede editar ni borrar.</p>
      <select aria-label="Paciente" (change)="filtrar($any($event.target).value)">
        <option value="">Todos los pacientes</option>
        @for (p of pacientes(); track p.id) {
          <option [value]="p.id" [selected]="p.id === paciente()">{{ p.nombre }}</option>
        }
      </select>
      @if (entradas.error()) {
        <app-no-cargo texto="No se pudo cargar el registro." [cargando]="entradas.isLoading()" (reintentar)="entradas.reload()" />
      } @else if (entradas.value(); as lista) {
        @for (grupo of dias(); track grupo.dia) {
          <h2>{{ grupo.dia }}</h2>
          <ul class="registro">
            @for (entrada of grupo.entradas; track entrada.id) {
              <li>
                <span>
                  <span class="secundario">{{ entrada.fecha ? (entrada.fecha.toDate() | date: 'HH:mm') : 'Ahora' }}</span>
                  {{ descripcion(entrada, uid) }}
                </span>
                @if (entrada.pacienteId && nombres().get(entrada.pacienteId); as nombre) {
                  <a [routerLink]="['/pacientes', entrada.pacienteId]">{{ nombre }}</a>
                }
              </li>
            }
          </ul>
        } @empty {
          <p class="secundario">{{ conexion.siVacio('Todavía no hay movimientos.') }}</p>
        }
        @if (lista.length === maximo) {
          <p class="secundario">Se muestran los últimos {{ maximo }} movimientos.</p>
        }
      } @else {
        <p class="secundario" role="status">Cargando...</p>
      }
    </main>
  `,
  styles: `
    .registro {
      list-style: none;
      margin: 0 0 1rem;
      padding: 0;

      li {
        display: flex;
        flex-direction: column;
        padding: 0.5rem 0;
        border-bottom: 1px solid var(--color-border);
      }
      a {
        display: inline-flex;
        align-items: center;
        align-self: flex-start;
        min-width: 44px;
        min-height: 44px;
        color: var(--color-primary);
      }
    }
  `,
})
export class Registro {
  private readonly router = inject(Router);
  private readonly registro = inject(RegistroService);
  protected readonly conexion = inject(Conexion);

  readonly paciente = input<string>();

  protected readonly uid = inject(Auth).currentUser?.uid;
  protected readonly maximo = MAX_ENTRADAS;
  protected readonly descripcion = descripcion;
  private readonly pacientesService = inject(PacientesService);
  // Si no se pueden leer, el registro se ve igual, sin nombres ni filtro
  private readonly pacientesLeidos = rxResource({ stream: () => this.pacientesService.pacientes() });
  protected readonly pacientes = computed(() => (this.pacientesLeidos.hasValue() ? this.pacientesLeidos.value() : []));
  protected readonly nombres = computed(() => new Map(this.pacientes().map((p) => [p.id, p.nombre])));
  protected readonly entradas = rxResource({ params: () => this.paciente() ?? '', stream: ({ params }) => this.registro.entradas(params || null) });
  // Las entradas llegan de la más nueva a la más vieja; una recién guardada todavía no tiene fecha y es de hoy
  protected readonly dias = computed(() => {
    const grupos: { dia: string; entradas: ConId<EntradaRegistro>[] }[] = [];
    for (const entrada of this.entradas.hasValue() ? this.entradas.value() : []) {
      const dia = formatDate(entrada.fecha?.toDate() ?? new Date(), 'dd/MM/yyyy', 'en-US');
      const ultimo = grupos.at(-1);
      if (ultimo?.dia === dia) ultimo.entradas.push(entrada);
      else grupos.push({ dia, entradas: [entrada] });
    }
    return grupos;
  });

  protected filtrar(pacienteId: string) {
    void this.router.navigate([], { queryParams: { paciente: pacienteId || null } });
  }
}

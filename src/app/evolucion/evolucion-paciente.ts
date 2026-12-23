import { formatDate } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ListaAdjuntos } from '../adjuntos/lista-adjuntos';
import { Conexion } from '../shared/conexion';
import { diaIso, fechaLegible } from '../shared/fechas';
import { ConId, Consulta } from '../shared/modelo';
import { NoCargo } from '../shared/no-cargo';
import { medicacionAl, movimientoComoTexto, porFecha, series, valorLegible } from './evolucion';
import { EvolucionService } from './evolucion.service';
import { Grafico } from './grafico';

// Pestaña "Evolución" del paciente: medicación en una fecha, cambios de medicación, paraclínica y un gráfico por estudio.
// Cada registro enlaza a la consulta de la que salió; uno anulado queda en el historial, pero no cuenta
@Component({
  selector: 'app-evolucion',
  imports: [FormsModule, Grafico, ListaAdjuntos, NoCargo, RouterLink],
  template: `
    @if (falla()) {
      <app-no-cargo texto="No se pudo cargar la evolución." [cargando]="cargando()" (reintentar)="recargar()" />
    } @else {
      <h2>Medicación</h2>
      <!-- Un toque por fecha: hoy y las de las consultas del paciente; cualquier otra, con el calendario -->
      <div class="fechas" role="group" aria-label="Medicación al">
        @for (f of fechasRapidas(); track f.valor) {
          <button type="button" [class]="fecha() === f.valor ? 'boton' : 'boton-secundario'" [attr.aria-pressed]="fecha() === f.valor" (click)="fecha.set(f.valor)">
            {{ f.texto }}
          </button>
        }
      </div>
      <label class="fecha">Otra fecha <input type="date" name="fecha" [ngModel]="fecha()" (ngModelChange)="fecha.set($event)" /></label>
      <ul class="lista vigentes">
        @for (v of vigentes(); track v.farmaco) {
          <li>
            <strong>{{ v.farmaco }}{{ v.dosis ? ' ' + v.dosis : '' }}</strong>
            <span class="secundario">Desde {{ legible(v.desde) }}{{ v.motivo ? ' · ' + v.motivo : '' }}</span>
            <a [routerLink]="enlace(v.consultaId)">{{ consulta(v.consultaId) }}</a>
          </li>
        } @empty {
          <li class="secundario">{{ cargando() ? 'Cargando...' : conexion.siVacio('Sin medicación registrada a esa fecha.') }}</li>
        }
      </ul>

      <h2>Cambios de medicación</h2>
      <ul class="lista movimientos">
        @for (m of movimientos(); track m.id) {
          <li [class.anulado]="m.anulado">
            <strong>{{ legible(m.fecha) }} · {{ texto(m) }}</strong>
            @if (m.motivo) {
              <span class="secundario">Motivo: {{ m.motivo }}</span>
            }
            <a [routerLink]="enlace(m.consultaId)">{{ consulta(m.consultaId) }}</a>
            @if (m.anulado) {
              <span class="secundario">Anulado</span>
            } @else {
              <button class="boton-secundario" type="button" (click)="anular('medicacion', m)">Anular</button>
            }
          </li>
        } @empty {
          <li class="secundario">{{ cargando() ? 'Cargando...' : conexion.siVacio('Todavía no hay cambios de medicación.') }}</li>
        }
      </ul>

      <h2>Paraclínica</h2>
      <ul class="lista resultados">
        @for (r of resultados(); track r.id) {
          <li [class.anulado]="r.anulado">
            <strong>{{ legible(r.fecha) }} · {{ r.estudio }} {{ valor(r.valor) }}{{ r.unidad ? ' ' + r.unidad : '' }}</strong>
            <a [routerLink]="enlace(r.consultaId)">{{ consulta(r.consultaId) }}</a>
            @if (r.anulado) {
              <span class="secundario">Anulado</span>
            } @else {
              <button class="boton-secundario" type="button" (click)="anular('paraclinica', r)">Anular</button>
            }
          </li>
        } @empty {
          <li class="secundario">{{ cargando() ? 'Cargando...' : conexion.siVacio('Todavía no hay resultados de estudios.') }}</li>
        }
      </ul>

      @if (estudios().length) {
        <label>
          Gráfico de
          <select name="estudio" [ngModel]="estudio()" (ngModelChange)="estudio.set($event)">
            @for (e of estudios(); track e) {
              <option [value]="e">{{ e }}</option>
            }
          </select>
        </label>
        @if (puntos(); as lista) {
          <app-grafico [titulo]="estudio()" [puntos]="lista" />
        }
      }

      <h2>Estudios adjuntos</h2>
      <app-lista-adjuntos [pacienteId]="pacienteId()" />
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    }
  `,
  styles: `
    /* Cada registro en su tarjeta, un dato por línea; el link a la consulta, con zona táctil completa */
    .vigentes li:not(.secundario),
    .movimientos li:not(.secundario),
    .resultados li:not(.secundario) {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.25rem;
      padding: 0.75rem 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.5rem;
    }
    .lista a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0;
      color: var(--color-primary);
      text-decoration: underline;
      background: none;
      border: 0;
    }
    .fechas {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .fecha {
      display: block;
      margin-bottom: 0.5rem;
      font-size: 0.875rem;
      color: var(--color-gray-text);
    }
    .anulado strong {
      text-decoration: line-through;
      color: var(--color-gray-text);
    }
  `,
})
export class EvolucionPaciente {
  private readonly evolucion = inject(EvolucionService);
  protected readonly conexion = inject(Conexion);

  readonly pacienteId = input.required<string>();
  readonly consultas = input.required<ConId<Consulta>[]>();

  private readonly medicacion = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.evolucion.medicacion(params) });
  private readonly paraclinica = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.evolucion.paraclinica(params) });

  protected readonly fecha = signal(diaIso(new Date()));
  protected readonly error = signal('');
  protected readonly falla = computed(() => !!this.medicacion.error() || !!this.paraclinica.error());
  protected readonly cargando = computed(() => this.medicacion.isLoading() || this.paraclinica.isLoading());
  // value() de un recurso con error lanza una excepción: se lee solo si hay valor
  private readonly eventos = computed(() => (this.medicacion.hasValue() ? this.medicacion.value() : []));
  private readonly estudiosHechos = computed(() => (this.paraclinica.hasValue() ? this.paraclinica.value() : []));
  protected readonly vigentes = computed(() => medicacionAl(this.eventos(), this.fecha()));
  // Más recientes primero
  protected readonly movimientos = computed(() => porFecha(this.eventos()).reverse());
  protected readonly resultados = computed(() => porFecha(this.estudiosHechos()).reverse());
  private readonly series = computed(() => series(this.estudiosHechos()));
  protected readonly estudios = computed(() => [...this.series().keys()].sort());
  protected readonly estudio = linkedSignal(() => this.estudios()[0] ?? '');
  protected readonly puntos = computed(() => this.series().get(this.estudio()));

  private readonly fechasDeConsultas = computed(() => new Map(this.consultas().map((c) => [c.id, c.fecha.toDate()])));
  // Hoy y los días de las últimas consultas (las consultas llegan de la más reciente a la más vieja)
  protected readonly fechasRapidas = computed(() => {
    const hoy = diaIso(new Date());
    const dias = [...new Set(this.consultas().map((c) => diaIso(c.fecha.toDate())))].filter((d) => d !== hoy).slice(0, 4);
    return [{ valor: hoy, texto: 'Hoy' }, ...dias.map((d) => ({ valor: d, texto: fechaLegible(d) }))];
  });

  protected readonly legible = fechaLegible;
  protected readonly texto = movimientoComoTexto;
  protected readonly valor = valorLegible;

  protected recargar() {
    for (const dato of [this.medicacion, this.paraclinica]) if (dato.error()) dato.reload();
  }

  protected enlace(consultaId: string) {
    return ['/pacientes', this.pacienteId(), 'consultas', consultaId];
  }

  protected consulta(consultaId: string) {
    const fecha = this.fechasDeConsultas().get(consultaId);
    return fecha ? `Consulta del ${formatDate(fecha, 'dd/MM/yyyy', 'en-US')}` : 'Consulta';
  }

  protected async anular(coleccion: 'medicacion' | 'paraclinica', registro: { id: string; consultaId: string }) {
    if (!confirm('¿Anular este registro? Queda en el historial, pero no cuenta en la medicación actual ni en los gráficos.')) return;
    this.error.set('');
    try {
      await this.evolucion.anular(this.pacienteId(), coleccion, registro);
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo anular. Probá de nuevo.');
    }
  }
}

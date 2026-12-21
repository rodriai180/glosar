import { formatDate } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ListaAdjuntos } from '../adjuntos/lista-adjuntos';
import { diaIso, fechaLegible } from '../shared/fechas';
import { ConId, Consulta } from '../shared/modelo';
import { medicacionAl, movimientoComoTexto, porFecha, series, valorLegible } from './evolucion';
import { EvolucionService } from './evolucion.service';
import { Grafico } from './grafico';

// Pestaña "Evolución" del paciente: medicación en una fecha, cambios de medicación, paraclínica y un gráfico por estudio.
// Cada registro enlaza a la consulta de la que salió; uno anulado queda en el historial, pero no cuenta
@Component({
  selector: 'app-evolucion',
  imports: [FormsModule, Grafico, ListaAdjuntos, RouterLink],
  template: `
    <h2>Medicación</h2>
    <label class="fecha">Al <input type="date" name="fecha" [ngModel]="fecha()" (ngModelChange)="fecha.set($event)" /></label>
    <ul class="lista vigentes">
      @for (v of vigentes(); track v.farmaco) {
        <li>
          <strong>{{ v.farmaco }}{{ v.dosis ? ' ' + v.dosis : '' }}</strong>
          <span class="secundario">Desde {{ legible(v.desde) }}{{ v.motivo ? ' · ' + v.motivo : '' }}</span>
          <a [routerLink]="enlace(v.consultaId)">{{ consulta(v.consultaId) }}</a>
        </li>
      } @empty {
        <li class="secundario">Sin medicación registrada a esa fecha.</li>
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
        <li class="secundario">Todavía no hay cambios de medicación.</li>
      }
    </ul>

    <h2>Paraclínica</h2>
    @if (resultados().length) {
      <table>
        <thead>
          <tr><th>Fecha</th><th>Estudio</th><th>Valor</th><th></th></tr>
        </thead>
        <tbody>
          @for (r of resultados(); track r.id) {
            <tr [class.anulado]="r.anulado">
              <td>{{ legible(r.fecha) }}</td>
              <td>{{ r.estudio }}</td>
              <td>{{ valor(r.valor) }}{{ r.unidad ? ' ' + r.unidad : '' }}</td>
              <td>
                <a [routerLink]="enlace(r.consultaId)">Consulta</a>
                @if (r.anulado) {
                  <span class="secundario"> · Anulado</span>
                } @else {
                  <button class="boton-secundario" type="button" (click)="anular('paraclinica', r)">Anular</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    } @else {
      <p class="secundario">Todavía no hay resultados de estudios.</p>
    }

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
  `,
  styles: `
    .fecha {
      display: block;
      margin-bottom: 0.5rem;
    }
    .anulado strong,
    .anulado td:not(:last-child) {
      text-decoration: line-through;
      color: var(--color-gray-text);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 1rem;
    }
    th,
    td {
      padding: 0.25rem;
      text-align: left;
      border-bottom: 1px solid var(--color-border);
    }
  `,
})
export class EvolucionPaciente {
  private readonly evolucion = inject(EvolucionService);

  readonly pacienteId = input.required<string>();
  readonly consultas = input.required<ConId<Consulta>[]>();

  private readonly medicacion = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.evolucion.medicacion(params) });
  private readonly paraclinica = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.evolucion.paraclinica(params) });

  protected readonly fecha = signal(diaIso(new Date()));
  protected readonly error = signal('');
  protected readonly vigentes = computed(() => medicacionAl(this.medicacion.value() ?? [], this.fecha()));
  // Más recientes primero
  protected readonly movimientos = computed(() => porFecha(this.medicacion.value() ?? []).reverse());
  protected readonly resultados = computed(() => porFecha(this.paraclinica.value() ?? []).reverse());
  private readonly series = computed(() => series(this.paraclinica.value() ?? []));
  protected readonly estudios = computed(() => [...this.series().keys()].sort());
  protected readonly estudio = linkedSignal(() => this.estudios()[0] ?? '');
  protected readonly puntos = computed(() => this.series().get(this.estudio()));

  private readonly fechasDeConsultas = computed(() => new Map(this.consultas().map((c) => [c.id, c.fecha.toDate()])));

  protected readonly legible = fechaLegible;
  protected readonly texto = movimientoComoTexto;
  protected readonly valor = valorLegible;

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

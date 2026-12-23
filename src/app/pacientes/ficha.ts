import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ListaAdjuntos } from '../adjuntos/lista-adjuntos';
import { VistaInforme } from '../consultas/vista-informe';
import { ExportarFhir } from '../importar-exportar/exportar-fhir';
import { ExportarPdf } from '../importar-exportar/exportar-pdf';
import { Conexion } from '../shared/conexion';
import { fechaNacimientoLegible } from '../shared/fechas';
import { ConId, Consulta, Paciente } from '../shared/modelo';

// Ficha del paciente: sus datos, la historia con cada consulta y su informe (más recientes primero; un toque abre el informe),
// los estudios adjuntos y, al final, exportar y el registro de accesos
@Component({
  selector: 'app-ficha',
  imports: [DatePipe, RouterLink, ExportarFhir, ExportarPdf, ListaAdjuntos, VistaInforme],
  template: `
    <dl class="datos">
      <dt>Documento</dt>
      <dd>{{ paciente().documento }}</dd>
      <dt>Nacimiento</dt>
      <dd>{{ fechaNacimiento() ?? 'Sin dato' }}</dd>
      <dt>Teléfono</dt>
      <dd>{{ paciente().telefono ?? 'Sin dato' }}</dd>
      <dt>Email</dt>
      <dd>{{ paciente().email ?? 'Sin dato' }}</dd>
      <dt>Dirección</dt>
      <dd>{{ paciente().direccion ?? 'Sin dato' }}</dd>
    </dl>
    <h2>Historia</h2>
    <ol class="historia">
      @for (consulta of consultas(); track consulta.id) {
        <li class="consulta">
          @if (!consulta.informe && consulta.estado === 'abierta') {
            <a class="abierta" [routerLink]="['/pacientes', pacienteId(), 'consultas', consulta.id]">
              <strong>{{ consulta.fecha.toDate() | date: 'dd/MM/yyyy' }} · {{ consulta.tipo }}</strong>
              <span class="secundario">{{ consulta.motivo }}</span>
              <span class="ver">Abierta · Continuar</span>
            </a>
          } @else {
          <details>
            <summary>
              <strong>{{ consulta.fecha.toDate() | date: 'dd/MM/yyyy' }} · {{ consulta.tipo }}</strong>
              <span class="secundario">{{ consulta.motivo }}</span>
              <span class="ver">{{ consulta.informe ? 'Ver informe' : 'Ver consulta' }}</span>
            </summary>
            @if (consulta.informe; as informe) {
              <app-vista-informe [informe]="informe" />
            } @else {
              <p class="secundario">Sin informe.</p>
            }
            <a [routerLink]="['/pacientes', pacienteId(), 'consultas', consulta.id]">Abrir consulta</a>
            <app-exportar-pdf [pacienteId]="pacienteId()" [consultaId]="consulta.id" />
          </details>
          }
        </li>
      } @empty {
        <li class="secundario">{{ consultas() ? conexion.siVacio('Todavía no hay consultas.') : 'Cargando...' }}</li>
      }
    </ol>

    <h2>Estudios adjuntos</h2>
    <app-lista-adjuntos [pacienteId]="pacienteId()" />

    <details class="plegable">
      <summary>Exportar</summary>
      <div class="exportar">
        <app-exportar-pdf [pacienteId]="pacienteId()" />
        <app-exportar-fhir [pacienteId]="pacienteId()" />
      </div>
    </details>
    <p><a class="boton-secundario" routerLink="/registro" [queryParams]="{ paciente: pacienteId() }">Registro de accesos del paciente</a></p>
  `,
  styles: `
    .exportar {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .datos {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.25rem 1rem;
      margin: 0 0 1rem;

      dt {
        color: var(--color-gray-text);
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
    }
    .historia {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .consulta {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    .abierta {
      display: flex;
      flex-direction: column;
      color: inherit;
      text-decoration: none;
    }
    .consulta summary {
      display: flex;
      flex-direction: column;
      cursor: pointer;
    }
    .ver {
      margin-top: 0.25rem;
      font-weight: 600;
      color: var(--color-primary);
    }
    details[open] .ver {
      display: none;
    }
    details > a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      margin-top: 0.5rem;
    }
    details app-exportar-pdf {
      display: block;
      margin-top: 0.5rem;
    }
  `,
})
export class Ficha {
  readonly pacienteId = input.required<string>();
  readonly paciente = input.required<Paciente>();
  readonly consultas = input.required<ConId<Consulta>[] | undefined>();
  protected readonly conexion = inject(Conexion);

  protected readonly fechaNacimiento = computed(() => fechaNacimientoLegible(this.paciente().fechaNacimiento));
}

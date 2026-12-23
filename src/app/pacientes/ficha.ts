import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ListaAdjuntos } from '../adjuntos/lista-adjuntos';
import { VistaInforme } from '../consultas/vista-informe';
import { ExportarFhir } from '../importar-exportar/exportar-fhir';
import { ExportarPdf } from '../importar-exportar/exportar-pdf';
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
          <details>
            <summary>
              <strong>{{ consulta.fecha.toDate() | date: 'dd/MM/yyyy' }} · {{ consulta.tipo }}</strong>
              <span class="secundario">{{ consulta.motivo }}</span>
            </summary>
            @if (consulta.informe; as informe) {
              <app-vista-informe [informe]="informe" />
            } @else {
              <p class="secundario">Consulta abierta, todavía sin informe.</p>
            }
            <a [routerLink]="['/pacientes', pacienteId(), 'consultas', consulta.id]">Abrir consulta</a>
            <app-exportar-pdf [pacienteId]="pacienteId()" [consultaId]="consulta.id" />
          </details>
        </li>
      } @empty {
        <li class="secundario">Todavía no hay consultas.</li>
      }
    </ol>

    <h2>Estudios adjuntos</h2>
    <app-lista-adjuntos [pacienteId]="pacienteId()" />

    <h2>Exportar</h2>
    <div class="exportar">
      <app-exportar-pdf [pacienteId]="pacienteId()" />
      <app-exportar-fhir [pacienteId]="pacienteId()" />
    </div>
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
      grid-template-columns: auto 1fr;
      gap: 0.25rem 1rem;
      margin: 0 0 1rem;

      dt {
        color: var(--color-gray-text);
      }
      dd {
        margin: 0;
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
    summary {
      display: flex;
      flex-direction: column;
      cursor: pointer;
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
  readonly consultas = input.required<ConId<Consulta>[]>();

  protected readonly fechaNacimiento = computed(() => fechaNacimientoLegible(this.paciente().fechaNacimiento));
}

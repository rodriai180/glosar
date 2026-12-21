import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Eventos } from '../evolucion/eventos';
import { eventosCompletos, RevisarEventos } from '../evolucion/revisar-eventos';
import { ErrorIa } from '../ia/ia.service';
import { conOcupado } from '../shared/accion';
import { PlantillasService } from '../plantillas/plantillas.service';
import { PlantillaPropuesta } from './historial';
import { ImportarService } from './importar.service';
import { ConsultaImportada } from './markdown';

// Después de importar (parte 30): la médica puede pedir a la IA la medicación y la paraclínica de todas las consultas
// y confirmarlas juntas, y una plantilla con las secciones que usa siempre. Cada cosa es una llamada a la IA
@Component({
  selector: 'app-historial-importado',
  imports: [DatePipe, RevisarEventos, RouterLink],
  template: `
    <p role="status">Paciente importado con {{ consultas().length }} {{ consultas().length === 1 ? 'consulta' : 'consultas' }}.</p>

    <h2>Medicación y paraclínica</h2>
    @if (eventosGuardados()) {
      <p class="secundario">Guardadas. Se ven en la pestaña Evolución del paciente.</p>
    } @else if (eventos(); as lista) {
      @for (e of lista; track $index) {
        @if (e.medicacion.length || e.paraclinica.length) {
          <h3>Consulta del {{ consultas()[$index].fecha | date: 'dd/MM/yyyy' }}</h3>
          <app-revisar-eventos [eventos]="e" (eventosChange)="cambiar($index, $event)" />
        }
      }
      @if (!encontrados()) {
        <p class="secundario">No se encontró medicación ni paraclínica en las consultas.</p>
      } @else {
        <button class="boton" type="button" [disabled]="ocupado() || !completos() || sinEventos()" (click)="guardarEventos(lista)">
          Guardar medicación y paraclínica
        </button>
      }
    } @else {
      <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="extraerEventos()">Buscar medicación y paraclínica en las consultas</button>
    }

    <h2>Plantilla</h2>
    @if (plantillaId(); as id) {
      <p class="secundario">Plantilla creada. <a [routerLink]="['/plantillas', id]">Revisarla</a></p>
    } @else if (plantilla(); as p) {
      <p>
        <strong>{{ p.nombre }}</strong> <span class="secundario">{{ p.tipoHistoria ?? 'Cualquier tipo de historia' }}</span>
      </p>
      <ol>
        @for (s of p.secciones; track $index) {
          <li>{{ s.titulo }} <span class="secundario">{{ s.instruccion }}</span></li>
        }
      </ol>
      <button class="boton" type="button" [disabled]="ocupado() || !p.secciones.length" (click)="crearPlantilla(p)">Crear plantilla</button>
    } @else {
      <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="proponerPlantilla()">Proponer una plantilla con las secciones que usás</button>
    }

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
    <p><a class="boton-secundario" [routerLink]="['/pacientes', pacienteId()]">Ir al paciente</a></p>
  `,
})
export class HistorialImportado {
  private readonly importador = inject(ImportarService);
  private readonly plantillas = inject(PlantillasService);

  readonly pacienteId = input.required<string>();
  readonly consultaIds = input.required<string[]>();
  readonly consultas = input.required<ConsultaImportada[]>();

  protected readonly eventos = signal<Eventos[] | null>(null);
  protected readonly eventosGuardados = signal(false);
  // Si la IA encontró algo (aunque después la médica lo descarte todo)
  protected readonly encontrados = signal(false);
  protected readonly plantilla = signal<PlantillaPropuesta | null>(null);
  protected readonly plantillaId = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');
  protected readonly sinEventos = computed(() => this.eventos()!.every((e) => !e.medicacion.length && !e.paraclinica.length));
  protected readonly completos = computed(() => this.eventos()!.every(eventosCompletos));

  private hacer(accion: () => Promise<void>) {
    return conOcupado(this.ocupado, this.error, accion, (error) => (error instanceof ErrorIa ? error.message : 'No se pudo completar. Probá de nuevo.'));
  }

  protected cambiar(i: number, eventos: Eventos) {
    this.eventos.update((lista) => lista!.map((e, k) => (k === i ? eventos : e)));
  }

  protected extraerEventos() {
    return this.hacer(async () => {
      const eventos = await this.importador.extraerEventos(this.pacienteId(), this.consultas());
      this.encontrados.set(eventos.some((e) => e.medicacion.length || e.paraclinica.length));
      this.eventos.set(eventos);
    });
  }

  protected guardarEventos(eventos: Eventos[]) {
    return this.hacer(async () => {
      await this.importador.guardarEventos(this.pacienteId(), this.consultaIds(), eventos);
      this.eventosGuardados.set(true);
    });
  }

  protected proponerPlantilla() {
    return this.hacer(async () => this.plantilla.set(await this.importador.proponerPlantilla(this.pacienteId(), this.consultas())));
  }

  protected crearPlantilla({ nombre, tipoHistoria, secciones }: PlantillaPropuesta) {
    return this.hacer(async () => this.plantillaId.set(await this.plantillas.crear({ nombre, tipoHistoria, secciones: secciones.map((s) => ({ ...s, campos: [] })) })));
  }
}

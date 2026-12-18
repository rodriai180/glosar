import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { PacientesService } from '../pacientes/pacientes.service';
import { paraInput } from '../shared/fechas';
import { Cita, ConId } from '../shared/modelo';
import { CitasService } from './citas.service';
import { GoogleCalendarService } from './google-calendar.service';

export const inicioDelDia = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
export const sumarDias = (fecha: Date, dias: number) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
// La semana empieza el lunes
export const inicioDeSemana = (fecha: Date) => sumarDias(inicioDelDia(fecha), -((fecha.getDay() + 6) % 7));

const DURACIONES = [15, 30, 45, 60];

// Agenda de citas, por día o por semana. Desde una cita se abre (o se inicia) la consulta del paciente
@Component({
  selector: 'app-agenda',
  imports: [DatePipe, ReactiveFormsModule],
  template: `
    <main class="pagina">
      <h1>Agenda</h1>
      @if (google.configurado) {
        @if (google.conectado()) {
          <p class="secundario">Google Calendar conectado: las citas se copian ahí con el nombre del paciente y la hora.</p>
        } @else {
          <button class="boton-secundario" type="button" [disabled]="!google.listo()" (click)="conectar()">Conectar Google Calendar</button>
        }
      }

      <nav class="pestanas" aria-label="Vista">
        <button type="button" [class.activa]="vista() === 'dia'" (click)="vista.set('dia')">Día</button>
        <button type="button" [class.activa]="vista() === 'semana'" (click)="vista.set('semana')">Semana</button>
      </nav>
      <div class="navegacion">
        <button class="boton-secundario" type="button" aria-label="Anterior" (click)="avanzar(-1)">&lsaquo;</button>
        <strong>
          @if (vista() === 'dia') {
            {{ dia() | date: 'EEEE d/MM/yyyy' }}
          } @else {
            Semana del {{ rango().desde | date: 'd/MM' }}
          }
        </strong>
        <button class="boton-secundario" type="button" aria-label="Siguiente" (click)="avanzar(1)">&rsaquo;</button>
        <button class="boton-secundario" type="button" (click)="dia.set(hoy())">Hoy</button>
      </div>

      @for (grupo of dias(); track grupo.dia.getTime()) {
        @if (vista() === 'semana') {
          <h2>{{ grupo.dia | date: 'EEEE d/MM' }}</h2>
        }
        <ul class="citas">
          @for (cita of grupo.citas; track cita.id) {
            <li>
              <div>
                <strong>{{ cita.inicio.toDate() | date: 'HH:mm' }}</strong> {{ cita.pacienteNombre }}
                <span class="secundario">({{ cita.duracionMinutos }} min{{ google.configurado && !cita.googleEventId ? ', sin sincronizar' : '' }})</span>
              </div>
              @if (moviendo() === cita.id) {
                <div class="acciones">
                  <input type="datetime-local" aria-label="Nueva fecha y hora" [value]="paraInput(cita.inicio.toDate())" #nueva />
                  <button class="boton-secundario" type="button" (click)="mover(cita, nueva.value)">Guardar</button>
                  <button class="boton-secundario" type="button" (click)="moviendo.set(null)">Volver</button>
                </div>
              } @else if (cancelando() === cita.id) {
                <div class="acciones">
                  <span>¿Cancelar esta cita?</span>
                  <button class="boton-secundario" type="button" (click)="cancelar(cita)">Sí, cancelar</button>
                  <button class="boton-secundario" type="button" (click)="cancelando.set(null)">No</button>
                </div>
              } @else {
                <div class="acciones">
                  <button class="boton-secundario" type="button" (click)="abrirConsulta(cita)">
                    {{ cita.consultaId ? 'Abrir consulta' : 'Iniciar consulta' }}
                  </button>
                  <button class="boton-secundario" type="button" (click)="moviendo.set(cita.id)">Mover</button>
                  <button class="boton-secundario" type="button" (click)="cancelando.set(cita.id)">Cancelar</button>
                </div>
              }
            </li>
          } @empty {
            <li class="secundario">{{ citas.hasValue() ? 'Sin citas.' : 'Cargando...' }}</li>
          }
        </ul>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <h2>Nueva cita</h2>
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="agendar()">
        <label>
          Paciente
          <select formControlName="pacienteId">
            <option value="" disabled>Elegí un paciente</option>
            @for (paciente of pacientes(); track paciente.id) {
              <option [value]="paciente.id">{{ paciente.nombre }}</option>
            }
          </select>
        </label>
        <label>Fecha y hora <input type="datetime-local" formControlName="inicio" /></label>
        <label>
          Duración
          <select formControlName="duracionMinutos">
            @for (minutos of duraciones; track minutos) {
              <option [ngValue]="minutos">{{ minutos }} minutos</option>
            }
          </select>
        </label>
        <button class="boton" type="submit" [disabled]="formulario.invalid || guardando()">Agendar</button>
      </form>
    </main>
  `,
  styles: `
    .navegacion {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 1rem 0;

      strong {
        flex: 1;
        text-align: center;
      }
    }
    .citas {
      list-style: none;
      margin: 0 0 1rem;
      padding: 0;

      li {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding: 0.75rem 0;
        border-bottom: 1px solid var(--color-border);
      }
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
  `,
})
export class Agenda {
  private readonly citasService = inject(CitasService);
  private readonly router = inject(Router);
  protected readonly google = inject(GoogleCalendarService);

  protected readonly hoy = () => inicioDelDia(new Date());
  protected readonly paraInput = paraInput;
  protected readonly duraciones = DURACIONES;
  protected readonly vista = signal<'dia' | 'semana'>('dia');
  protected readonly dia = signal(this.hoy());
  protected readonly rango = computed(() => {
    const desde = this.vista() === 'dia' ? this.dia() : inicioDeSemana(this.dia());
    return { desde, hasta: sumarDias(desde, this.vista() === 'dia' ? 1 : 7) };
  });
  protected readonly citas = rxResource({ params: this.rango, stream: ({ params }) => this.citasService.citas(params.desde, params.hasta) });
  protected readonly dias = computed(() => {
    const { desde, hasta } = this.rango();
    const grupos: { dia: Date; citas: ConId<Cita>[] }[] = [];
    for (let dia = desde; dia < hasta; dia = sumarDias(dia, 1)) {
      const siguiente = sumarDias(dia, 1);
      grupos.push({ dia, citas: (this.citas.value() ?? []).filter((c) => c.inicio.toDate() >= dia && c.inicio.toDate() < siguiente) });
    }
    return grupos;
  });
  protected readonly pacientes = toSignal(inject(PacientesService).pacientes(), { initialValue: [] });
  protected readonly moviendo = signal<string | null>(null);
  protected readonly cancelando = signal<string | null>(null);
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    pacienteId: ['', Validators.required],
    inicio: [paraInput(new Date(new Date().setMinutes(0, 0, 0) + 3_600_000)), Validators.required],
    duracionMinutos: [30],
  });

  constructor() {
    if (this.google.configurado) void this.google.cargar();
  }

  protected avanzar(sentido: 1 | -1) {
    this.dia.update((dia) => sumarDias(dia, sentido * (this.vista() === 'dia' ? 1 : 7)));
  }

  protected async conectar() {
    this.error.set('');
    try {
      await this.google.conectar();
      await this.citasService.sincronizarPendientes();
    } catch {
      this.error.set('No se pudo conectar Google Calendar. Probá de nuevo.');
    }
  }

  protected async agendar() {
    this.guardando.set(true);
    this.error.set('');
    const { pacienteId, inicio, duracionMinutos } = this.formulario.getRawValue();
    const pacienteNombre = this.pacientes().find((p) => p.id === pacienteId)!.nombre;
    try {
      await this.citasService.crear({ pacienteId, pacienteNombre, inicio: new Date(inicio), duracionMinutos });
      this.dia.set(inicioDelDia(new Date(inicio)));
      this.formulario.controls.pacienteId.reset();
    } catch {
      this.error.set('No se pudo agendar la cita. Probá de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }

  // Una cita que ya está en Google solo se cambia con Google conectado, para no dejar allá un evento viejo.
  // Conectar va primero, directo del toque, para que el navegador permita la ventana de Google
  private async conGoogle(cita: ConId<Cita>, cambio: () => Promise<void>, mensaje: string) {
    this.error.set('');
    try {
      if (cita.googleEventId && !this.google.conectado()) await this.google.conectar();
      await cambio();
      this.moviendo.set(null);
      this.cancelando.set(null);
    } catch {
      this.error.set(mensaje);
    }
  }

  protected mover(cita: ConId<Cita>, valor: string) {
    return this.conGoogle(cita, () => this.citasService.mover(cita, new Date(valor)), 'No se pudo mover la cita. Probá de nuevo.');
  }

  protected cancelar(cita: ConId<Cita>) {
    return this.conGoogle(cita, () => this.citasService.cancelar(cita), 'No se pudo cancelar la cita. Probá de nuevo.');
  }

  protected abrirConsulta(cita: ConId<Cita>) {
    if (cita.consultaId) return this.router.navigate(['/pacientes', cita.pacienteId, 'consultas', cita.consultaId]);
    return this.router.navigate(['/pacientes', cita.pacienteId, 'consultas', 'nueva'], {
      queryParams: { cita: cita.id, fecha: paraInput(cita.inicio.toDate()) },
    });
  }
}

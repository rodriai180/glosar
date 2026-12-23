import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { combineLatest, map } from 'rxjs';
import { PlantillasService } from '../plantillas/plantillas.service';
import { PLANTILLA_SIN_TIPO } from '../plantillas/tipos';
import { conOcupado } from '../shared/accion';
import { paraInput } from '../shared/fechas';
import { ConId, Consulta, TIPOS_CONSULTA, TIPOS_HISTORIA, TipoConsulta, TipoHistoria } from '../shared/modelo';
import { ConsultasService } from './consultas.service';
import { copiaDePlantilla, opcionesDePlantilla, plantillaPropuesta } from './datos-consulta';

// "Cambiar datos" de una consulta abierta: fecha, tipo de historia, plantilla, tipo y motivo. Plegado: la consulta
// se abre con valores por defecto y esto es para corregirlos. Si no se cambia la plantilla se conserva la copia
// que ya tiene la consulta (aunque la plantilla original haya cambiado o ya no exista)
@Component({
  selector: 'app-cambiar-datos',
  imports: [ReactiveFormsModule],
  template: `
    <details class="tarjeta" [open]="abierto()" (toggle)="abierto.set($any($event.target).open)">
      <summary>Cambiar datos</summary>
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar()">
        <label>Fecha y hora <input type="datetime-local" formControlName="fecha" /></label>
        <label>
          Tipo de historia
          <select formControlName="tipoHistoria">
            @for (tipo of tiposHistoria; track tipo) {
              <option [value]="tipo">{{ tipo }}</option>
            }
          </select>
        </label>
        <label>
          Plantilla
          <select formControlName="plantillaId">
            @for (plantilla of opciones(); track plantilla.id) {
              <option [value]="plantilla.id">{{ plantilla.nombre }}</option>
            }
          </select>
        </label>
        <label>
          Tipo de consulta
          <select formControlName="tipo">
            @for (tipo of tipos; track tipo) {
              <option [value]="tipo">{{ tipo }}</option>
            }
          </select>
        </label>
        <label>Motivo (opcional) <textarea formControlName="motivo" rows="2"></textarea></label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="boton-secundario" type="submit" [disabled]="formulario.invalid || guardando()">Guardar cambios</button>
      </form>
    </details>
    @if (guardado()) {
      <p class="secundario" role="status">Datos guardados.</p>
    }
  `,
  styles: `
    .tarjeta {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    summary {
      min-height: 44px;
      display: flex;
      align-items: center;
      cursor: pointer;
    }
    form {
      margin-top: 0.75rem;
    }
  `,
})
export class CambiarDatos implements OnInit {
  private readonly consultas = inject(ConsultasService);
  private readonly plantillas = inject(PlantillasService);

  readonly pacienteId = input.required<string>();
  readonly consulta = input.required<ConId<Consulta>>();

  protected readonly tipos = TIPOS_CONSULTA;
  protected readonly tiposHistoria = TIPOS_HISTORIA;
  protected readonly abierto = signal(false);
  protected readonly guardando = signal(false);
  protected readonly guardado = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    fecha: ['', Validators.required],
    tipoHistoria: [TIPOS_HISTORIA[0] as TipoHistoria],
    plantillaId: ['', Validators.required],
    tipo: ['Control' as TipoConsulta],
    motivo: [''],
  });

  private readonly datos = toSignal(combineLatest([this.plantillas.plantillas(), this.plantillas.porTipo()]).pipe(map(([todas, porTipo]) => ({ todas, porTipo }))));
  private readonly tipoHistoria = signal<TipoHistoria>(TIPOS_HISTORIA[0]);
  // La copia que ya tiene la consulta (las de la v1 no tienen) siempre está entre las opciones
  private readonly copia = computed(() => this.consulta().plantilla ?? PLANTILLA_SIN_TIPO);
  protected readonly opciones = computed(() => {
    const deTipo = opcionesDePlantilla(this.datos()?.todas ?? [], this.tipoHistoria());
    const copia = this.copia();
    return deTipo.some((p) => p.id === copia.id) ? deTipo : [{ ...copia, tipoHistoria: this.tipoHistoria() }, ...deTipo];
  });

  constructor() {
    // Al cambiar el tipo de historia se propone su plantilla
    this.formulario.controls.tipoHistoria.valueChanges.pipe(takeUntilDestroyed()).subscribe((tipo) => {
      this.tipoHistoria.set(tipo);
      const propuesta = plantillaPropuesta(opcionesDePlantilla(this.datos()?.todas ?? [], tipo), this.datos()?.porTipo[tipo]);
      if (propuesta) this.formulario.controls.plantillaId.setValue(propuesta.id);
    });
  }

  ngOnInit() {
    const c = this.consulta();
    const tipoHistoria = c.tipoHistoria ?? TIPOS_HISTORIA[0];
    this.tipoHistoria.set(tipoHistoria);
    this.formulario.setValue(
      { fecha: paraInput(c.fecha.toDate()), tipoHistoria, plantillaId: this.copia().id, tipo: c.tipo, motivo: c.motivo },
      { emitEvent: false },
    );
  }

  protected guardar() {
    const { fecha, tipo, tipoHistoria, plantillaId, motivo } = this.formulario.getRawValue();
    const plantilla = plantillaId === this.copia().id ? this.copia() : this.opciones().find((p) => p.id === plantillaId)!;
    this.guardado.set(false);
    return conOcupado(
      this.guardando,
      this.error,
      async () => {
        await this.consultas.cambiarDatos(this.pacienteId(), this.consulta().id, { fecha: new Date(fecha), tipo, tipoHistoria, plantilla: copiaDePlantilla(plantilla), motivo: motivo.trim() });
        this.abierto.set(false);
        this.guardado.set(true);
      },
      'No se pudieron guardar los cambios. Probá de nuevo.',
    );
  }
}

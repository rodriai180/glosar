import { Component, computed, effect, inject, input, OnInit, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CitasService } from '../calendario/citas.service';
import { PlantillasService } from '../plantillas/plantillas.service';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { conOcupado } from '../shared/accion';
import { paraInput } from '../shared/fechas';
import { TIPOS_CONSULTA, TIPOS_HISTORIA, TipoConsulta, TipoHistoria } from '../shared/modelo';
import { ConsultasService } from './consultas.service';

// Desde la agenda llega con la cita (?cita=id&fecha=...): la fecha viene de la cita y la consulta queda vinculada a ella.
// Desde el asistente puede llegar con el motivo (?motivo=...).
// El tipo de historia viene con el de la última consulta del paciente, y la plantilla con la propuesta para ese tipo;
// la plantilla se copia en la consulta al abrirla
@Component({
  selector: 'app-nueva-consulta',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="pagina">
      <h1>Nueva consulta</h1>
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
        <label>Motivo <textarea formControlName="motivo" rows="3"></textarea></label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="boton" type="submit" [disabled]="formulario.invalid || guardando()">Abrir consulta</button>
        <a class="boton-secundario" [routerLink]="['/pacientes', pacienteId()]">Cancelar</a>
      </form>
    </main>
  `,
})
export class NuevaConsulta implements OnInit {
  private readonly consultas = inject(ConsultasService);
  private readonly plantillas = inject(PlantillasService);
  private readonly router = inject(Router);
  private readonly citas = inject(CitasService);

  readonly pacienteId = input.required<string>();
  readonly cita = input<string>();
  readonly fecha = input<string>();
  readonly motivo = input<string>();

  protected readonly tipos = TIPOS_CONSULTA;
  protected readonly tiposHistoria = TIPOS_HISTORIA;
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    fecha: [paraInput(new Date()), Validators.required],
    tipoHistoria: [TIPOS_HISTORIA[0] as TipoHistoria],
    plantillaId: ['', Validators.required],
    tipo: ['Control' as TipoConsulta],
    motivo: ['', Validators.required],
  });

  private readonly todas = toSignal(this.plantillas.plantillas());
  private readonly porTipo = toSignal(this.plantillas.porTipo());
  private readonly tipoHistoria = toSignal(this.formulario.controls.tipoHistoria.valueChanges, { initialValue: TIPOS_HISTORIA[0] });
  // La del tipo, las propias de ese tipo y las que sirven para cualquiera
  protected readonly opciones = computed(() => {
    const tipo = this.tipoHistoria();
    return (this.todas() ?? [PLANTILLAS_DE_TIPO[tipo]]).filter((p) => p.tipoHistoria === tipo || p.tipoHistoria === null);
  });

  constructor() {
    effect(() => {
      const opciones = this.opciones();
      const propuesta = this.porTipo()?.[this.tipoHistoria()];
      untracked(() => this.formulario.controls.plantillaId.setValue(opciones.some((p) => p.id === propuesta) ? propuesta! : opciones[0].id));
    });
  }

  async ngOnInit() {
    if (this.fecha()) this.formulario.controls.fecha.setValue(this.fecha()!);
    if (this.motivo()) this.formulario.controls.motivo.setValue(this.motivo()!);
    const anteriores = await firstValueFrom(this.consultas.consultas(this.pacienteId()));
    const ultimo = anteriores.find((consulta) => consulta.tipoHistoria)?.tipoHistoria;
    if (ultimo) this.formulario.controls.tipoHistoria.setValue(ultimo);
  }

  protected guardar() {
    const { fecha, tipo, tipoHistoria, plantillaId, motivo } = this.formulario.getRawValue();
    const { id, nombre, secciones } = this.opciones().find((p) => p.id === plantillaId)!;
    return conOcupado(
      this.guardando,
      this.error,
      async () => {
        const consultaId = await this.consultas.crear(this.pacienteId(), { fecha: new Date(fecha), tipo, tipoHistoria, plantilla: { id, nombre, secciones }, motivo: motivo.trim() });
        if (this.cita()) await this.citas.vincularConsulta(this.cita()!, this.pacienteId(), consultaId);
        await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', consultaId]);
      },
      'No se pudo abrir la consulta. Probá de nuevo.',
    );
  }
}

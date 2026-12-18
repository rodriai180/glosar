import { Component, inject, input, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CitasService } from '../calendario/citas.service';
import { paraInput } from '../shared/fechas';
import { TIPOS_CONSULTA, TipoConsulta } from '../shared/modelo';
import { ConsultasService } from './consultas.service';

// Desde la agenda llega con la cita (?cita=id&fecha=...): la fecha viene de la cita y la consulta queda vinculada a ella.
// Desde el asistente puede llegar con el motivo (?motivo=...)
@Component({
  selector: 'app-nueva-consulta',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="pagina">
      <h1>Nueva consulta</h1>
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar()">
        <label>Fecha y hora <input type="datetime-local" formControlName="fecha" /></label>
        <label>
          Tipo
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
  private readonly router = inject(Router);
  private readonly citas = inject(CitasService);

  readonly pacienteId = input.required<string>();
  readonly cita = input<string>();
  readonly fecha = input<string>();
  readonly motivo = input<string>();

  protected readonly tipos = TIPOS_CONSULTA;
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    fecha: [paraInput(new Date()), Validators.required],
    tipo: ['Control' as TipoConsulta],
    motivo: ['', Validators.required],
  });

  ngOnInit() {
    if (this.fecha()) this.formulario.controls.fecha.setValue(this.fecha()!);
    if (this.motivo()) this.formulario.controls.motivo.setValue(this.motivo()!);
  }

  protected async guardar() {
    this.guardando.set(true);
    this.error.set('');
    const { fecha, tipo, motivo } = this.formulario.getRawValue();
    try {
      const id = await this.consultas.crear(this.pacienteId(), { fecha: new Date(fecha), tipo, motivo: motivo.trim() });
      if (this.cita()) await this.citas.vincularConsulta(this.cita()!, this.pacienteId(), id);
      await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', id]);
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo abrir la consulta. Probá de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }
}

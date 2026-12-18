import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TIPOS_CONSULTA, TipoConsulta } from '../shared/modelo';
import { ConsultasService } from './consultas.service';

// Fecha y hora actuales en el formato de <input type="datetime-local">
function ahoraLocal() {
  const ahora = new Date();
  ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
  return ahora.toISOString().slice(0, 16);
}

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
export class NuevaConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly router = inject(Router);

  readonly pacienteId = input.required<string>();

  protected readonly tipos = TIPOS_CONSULTA;
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    fecha: [ahoraLocal(), Validators.required],
    tipo: ['Control' as TipoConsulta],
    motivo: ['', Validators.required],
  });

  protected async guardar() {
    this.guardando.set(true);
    this.error.set('');
    const { fecha, tipo, motivo } = this.formulario.getRawValue();
    try {
      const id = await this.consultas.crear(this.pacienteId(), { fecha: new Date(fecha), tipo, motivo: motivo.trim() });
      await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', id]);
    } catch {
      this.error.set('No se pudo abrir la consulta. Probá de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }
}

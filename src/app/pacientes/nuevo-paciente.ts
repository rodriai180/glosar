import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PacientesService } from './pacientes.service';

@Component({
  selector: 'app-nuevo-paciente',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="pagina">
      <h1>Nuevo paciente</h1>
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar()">
        <label>Nombre y apellido <input formControlName="nombre" autocomplete="off" /></label>
        <label>Documento <input formControlName="documento" autocomplete="off" /></label>
        <label>Fecha de nacimiento (opcional) <input type="date" formControlName="fechaNacimiento" /></label>
        <label>Teléfono (opcional) <input type="tel" formControlName="telefono" autocomplete="off" /></label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="boton" type="submit" [disabled]="formulario.invalid || guardando()">Guardar</button>
        <a class="boton-secundario" routerLink="/">Cancelar</a>
      </form>
    </main>
  `,
})
export class NuevoPaciente {
  private readonly pacientes = inject(PacientesService);
  private readonly router = inject(Router);

  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    nombre: ['', Validators.required],
    documento: ['', Validators.required],
    fechaNacimiento: [''],
    telefono: [''],
  });

  protected async guardar() {
    this.guardando.set(true);
    this.error.set('');
    const { nombre, documento, fechaNacimiento, telefono } = this.formulario.getRawValue();
    try {
      const id = await this.pacientes.crear({
        nombre: nombre.trim(),
        documento: documento.trim(),
        fechaNacimiento: fechaNacimiento || null,
        telefono: telefono.trim() || null,
      });
      await this.router.navigate(['/pacientes', id]);
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo guardar el paciente. Probá de nuevo.');
    } finally {
      this.guardando.set(false);
    }
  }
}

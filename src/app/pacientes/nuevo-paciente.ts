import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { conOcupado } from '../shared/accion';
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
        <label>Email (opcional) <input type="email" formControlName="email" autocomplete="off" /></label>
        <label>Dirección (opcional) <input formControlName="direccion" autocomplete="off" /></label>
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
    email: [''],
    direccion: [''],
  });

  protected guardar() {
    const { nombre, documento, fechaNacimiento, telefono, email, direccion } = this.formulario.getRawValue();
    return conOcupado(
      this.guardando,
      this.error,
      async () => {
        const id = await this.pacientes.crear({
          nombre: nombre.trim(),
          documento: documento.trim(),
          fechaNacimiento: fechaNacimiento || null,
          telefono: telefono.trim() || null,
          email: email.trim() || null,
          direccion: direccion.trim() || null,
        });
        await this.router.navigate(['/pacientes', id]);
      },
      'No se pudo guardar el paciente. Probá de nuevo.',
    );
  }
}

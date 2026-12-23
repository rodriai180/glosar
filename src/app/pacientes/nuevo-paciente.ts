import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { conOcupado } from '../shared/accion';
import { PacientesService } from './pacientes.service';

// A la vista solo lo obligatorio; el resto detrás de "Agregar más datos".
// Desde el buscador sin resultados llega lo que se escribió, en el estado de la navegación: nunca en la URL,
// que queda en el historial del navegador sin cifrar
@Component({
  selector: 'app-nuevo-paciente',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="pagina">
      <h1>Nuevo paciente</h1>
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar()">
        <label>Nombre y apellido <input formControlName="nombre" autocomplete="off" /></label>
        <label>Documento <input formControlName="documento" inputmode="numeric" autocomplete="off" /></label>
        @if (masDatos()) {
          <label>Fecha de nacimiento (opcional) <input type="date" formControlName="fechaNacimiento" /></label>
          <label>Teléfono (opcional) <input type="tel" inputmode="tel" formControlName="telefono" autocomplete="off" /></label>
          <label>Email (opcional) <input type="email" formControlName="email" autocomplete="off" /></label>
          <label>Dirección (opcional) <input formControlName="direccion" autocomplete="off" /></label>
        } @else {
          <button type="button" class="boton-secundario" (click)="masDatos.set(true)">Agregar más datos</button>
        }
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (falta(); as datos) {
          <p class="secundario falta">Para guardar, completá {{ datos }}.</p>
        }
        <button class="boton" type="submit" [disabled]="formulario.invalid || guardando()">Guardar</button>
        <a class="boton-secundario" routerLink="/">Cancelar</a>
      </form>
    </main>
  `,
  styles: `
    .falta {
      margin: 0;
    }
  `,
})
export class NuevoPaciente {
  private readonly pacientes = inject(PacientesService);
  private readonly router = inject(Router);

  protected readonly masDatos = signal(false);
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

  constructor() {
    const escrito = this.router.currentNavigation()?.extras.state as { nombre?: string; documento?: string } | undefined;
    this.formulario.patchValue({ nombre: escrito?.nombre ?? '', documento: escrito?.documento ?? '' });
  }

  // Por qué Guardar está apagado; vacío si se puede guardar
  protected falta() {
    const { nombre, documento } = this.formulario.controls;
    return [nombre.invalid && 'el nombre', documento.invalid && 'el documento'].filter(Boolean).join(' y ');
  }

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
        await this.router.navigate(['/pacientes', id], { replaceUrl: true });
      },
      'No se pudo guardar el paciente. Probá de nuevo.',
    );
  }
}

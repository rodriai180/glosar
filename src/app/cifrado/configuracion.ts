import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { conOcupado } from '../shared/accion';
import { ClaveService, problemaFraseNueva } from './clave.service';
import { CodigoRecuperacion } from './codigo-recuperacion';

// Configuración: por ahora, solo la frase secreta. Provisorio: la app empieza sin frase (ver FRASE_PROVISORIA)
// y acá la médica crea la suya cuando quiera, sin perder lo cargado
@Component({
  selector: 'app-configuracion',
  imports: [CodigoRecuperacion, ReactiveFormsModule],
  template: `
    <main class="pagina">
      @if (codigo()) {
        <app-codigo-recuperacion [codigo]="codigo()" (listo)="volver()" />
      } @else {
        <h1>Configuración</h1>
        <h2>Frase secreta</h2>
        @if (clave.sinFrase()) {
          <p class="error">
            Todavía no creaste tu frase secreta: los datos que identifican a tus pacientes no están
            protegidos. Creala antes de cargar pacientes reales.
          </p>
          <p class="secundario">
            La frase secreta protege el nombre, el documento y los datos de contacto de tus pacientes:
            sin ella nadie los puede leer. La app la pide al entrar y a los 30 minutos sin uso.
            Usá al menos 12 letras o números: puede ser una frase que recuerdes fácil.
          </p>
          <form class="formulario" [formGroup]="formulario" (ngSubmit)="crear()">
            <label
              >Frase secreta
              <input type="password" formControlName="frase" autocomplete="new-password"
            /></label>
            <label
              >Repetí la frase
              <input type="password" formControlName="repetir" autocomplete="new-password"
            /></label>
            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button class="boton" type="submit" [disabled]="ocupado()">
              {{ ocupado() ? 'Creando...' : 'Crear frase' }}
            </button>
          </form>
        } @else {
          <p class="secundario">
            Ya la creaste. Protege el nombre, el documento y los datos de contacto de tus pacientes:
            sin ella nadie los puede leer. La app la pide al entrar y a los 30 minutos sin uso.
          </p>
        }
      }
    </main>
  `,
})
export class Configuracion {
  protected readonly clave = inject(ClaveService);
  private readonly router = inject(Router);
  protected readonly codigo = signal('');
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({ frase: [''], repetir: [''] });

  protected crear() {
    const { frase, repetir } = this.formulario.getRawValue();
    const problema = problemaFraseNueva(frase, repetir);
    if (problema) return this.error.set(problema);
    return conOcupado(
      this.ocupado,
      this.error,
      async () => this.codigo.set(await this.clave.crearFrase(frase)),
      'No se pudo crear la frase. Probá de nuevo.',
    );
  }

  protected volver() {
    return this.router.navigateByUrl('/');
  }
}

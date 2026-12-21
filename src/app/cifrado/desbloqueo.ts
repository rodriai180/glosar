import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { conOcupado } from '../shared/accion';
import { SecretoIncorrecto } from './cifrado';
import { ClaveService, MINIMO_FRASE } from './clave.service';

type Modo = 'cargando' | 'crear' | 'desbloquear' | 'recuperar' | 'codigo';

const incorrecto = (texto: string) => (error: unknown) =>
  error instanceof SecretoIncorrecto ? texto : 'No se pudo completar. Probá de nuevo.';

// Frase secreta: crearla la primera vez (y guardar el código de recuperación), desbloquear al entrar, o recuperar con el código
@Component({
  selector: 'app-desbloqueo',
  imports: [ReactiveFormsModule],
  template: `
    <main class="pagina">
      @switch (modo()) {
        @case ('cargando') {
          <p class="secundario">Cargando...</p>
        }
        @case ('crear') {
          <h1>Creá tu frase secreta</h1>
          <p class="secundario">
            Con esta frase se cifran en el celular los datos que identifican a tus pacientes. Solo
            vos la sabés. Usá al menos 12 caracteres: puede ser una frase que recuerdes fácil.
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
        }
        @case ('desbloquear') {
          <h1>Desbloquear</h1>
          <p class="secundario">Escribí tu frase secreta para ver los datos de tus pacientes.</p>
          <form class="formulario" [formGroup]="formulario" (ngSubmit)="desbloquear()">
            <label
              >Frase secreta
              <input type="password" formControlName="frase" autocomplete="current-password"
            /></label>
            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button class="boton" type="submit" [disabled]="ocupado()">
              {{ ocupado() ? 'Desbloqueando...' : 'Desbloquear' }}
            </button>
            <button class="boton-secundario" type="button" (click)="cambiar('recuperar')">
              Olvidé mi frase
            </button>
          </form>
        }
        @case ('recuperar') {
          <h1>Recuperar con el código</h1>
          <p class="secundario">
            Escribí el código de recuperación que guardaste y elegí una frase nueva. El código sirve
            una sola vez: después vas a recibir uno nuevo.
          </p>
          <form class="formulario" [formGroup]="formulario" (ngSubmit)="recuperar()">
            <label
              >Código de recuperación
              <input formControlName="codigo" autocomplete="off" autocapitalize="characters"
            /></label>
            <label
              >Frase nueva
              <input type="password" formControlName="frase" autocomplete="new-password"
            /></label>
            <label
              >Repetí la frase nueva
              <input type="password" formControlName="repetir" autocomplete="new-password"
            /></label>
            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button class="boton" type="submit" [disabled]="ocupado()">
              {{ ocupado() ? 'Recuperando...' : 'Recuperar' }}
            </button>
            <button class="boton-secundario" type="button" (click)="cambiar('desbloquear')">
              Volver
            </button>
          </form>
        }
        @case ('codigo') {
          <h1>Tu código de recuperación</h1>
          <p>
            Guardalo en papel, fuera del celular. Sirve una sola vez, si te olvidás de la frase. Si
            perdés la frase y el código, los datos de tus pacientes no se pueden recuperar.
          </p>
          <p class="codigo">{{ codigo() }}</p>
          <div class="formulario">
            <button class="boton-secundario" type="button" (click)="imprimir()">Imprimir</button>
            <button class="boton" type="button" (click)="continuar()">Ya lo guardé</button>
          </div>
        }
      }
    </main>
  `,
  styles: `
    .codigo {
      font-family: monospace;
      font-size: 1.4rem;
      letter-spacing: 0.05em;
      text-align: center;
      padding: 1rem;
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
  `,
})
export class Desbloqueo {
  // Adónde volver después de desbloquear (la ruta que pidió la clave)
  readonly volver = input<string>();

  private readonly clave = inject(ClaveService);
  private readonly router = inject(Router);
  protected readonly modo = signal<Modo>('cargando');
  protected readonly codigo = signal('');
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    frase: [''],
    repetir: [''],
    codigo: [''],
  });

  constructor() {
    this.clave.existe().then((existe) => this.modo.set(existe ? 'desbloquear' : 'crear'));
  }

  protected cambiar(modo: Modo) {
    this.formulario.reset();
    this.error.set('');
    this.modo.set(modo);
  }

  // null si la frase nueva sirve; si no, el motivo
  private problemaFraseNueva() {
    const { frase, repetir } = this.formulario.getRawValue();
    if (frase.length < MINIMO_FRASE)
      return `La frase tiene que tener al menos ${MINIMO_FRASE} caracteres.`;
    return frase === repetir ? null : 'Las frases no coinciden.';
  }

  protected crear() {
    const problema = this.problemaFraseNueva();
    if (problema) return this.error.set(problema);
    return conOcupado(
      this.ocupado,
      this.error,
      () => this.mostrarCodigo(this.clave.crear(this.formulario.getRawValue().frase)),
      'No se pudo crear la frase. Probá de nuevo.',
    );
  }

  protected desbloquear() {
    return conOcupado(
      this.ocupado,
      this.error,
      async () => {
        await this.clave.desbloquear(this.formulario.getRawValue().frase);
        await this.continuar();
      },
      incorrecto('La frase no es correcta.'),
    );
  }

  protected recuperar() {
    const problema = this.problemaFraseNueva();
    if (problema) return this.error.set(problema);
    const { codigo, frase } = this.formulario.getRawValue();
    return conOcupado(
      this.ocupado,
      this.error,
      () => this.mostrarCodigo(this.clave.recuperar(codigo, frase)),
      incorrecto('El código no es correcto.'),
    );
  }

  private async mostrarCodigo(codigo: Promise<string>) {
    this.codigo.set(await codigo);
    this.formulario.reset();
    this.modo.set('codigo');
  }

  protected imprimir() {
    window.print();
  }

  protected continuar() {
    return this.router.navigateByUrl(this.volver() ?? '/');
  }
}

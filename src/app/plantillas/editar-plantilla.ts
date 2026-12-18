import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PLANTILLA_POR_DEFECTO, PlantillasService } from './plantillas.service';

// Crear o editar una plantilla propia. La de por defecto solo se ve y se puede elegir como predeterminada
@Component({
  selector: 'app-editar-plantilla',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="pagina">
      <a routerLink="/plantillas">Volver a plantillas</a>
      <h1>{{ nueva() ? 'Nueva plantilla' : (plantilla.value()?.nombre ?? 'Plantilla') }}</h1>
      @if (porDefecto()) {
        <p class="secundario">La plantilla por defecto no se puede editar. Para cambiarla, creá una nueva: empieza con este mismo texto.</p>
      }
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar()">
        <label>Nombre <input formControlName="nombre" autocomplete="off" /></label>
        <label>
          Secciones del informe
          <textarea formControlName="contenido" rows="12"></textarea>
        </label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (!porDefecto()) {
          <button class="boton" type="submit" [disabled]="formulario.invalid || ocupado()">Guardar</button>
        }
        @if (!nueva()) {
          @if (esPredeterminada()) {
            <p class="secundario" role="status">Es la plantilla predeterminada.</p>
          } @else {
            <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="usarComoPredeterminada()">Usar como predeterminada</button>
          }
        }
        @if (!nueva() && !porDefecto()) {
          <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="borrar()">Borrar plantilla</button>
        }
      </form>
    </main>
  `,
})
export class EditarPlantilla {
  private readonly servicio = inject(PlantillasService);
  private readonly router = inject(Router);

  // Sin id es una plantilla nueva (ruta /plantillas/nueva)
  readonly plantillaId = input<string>();

  protected readonly nueva = computed(() => !this.plantillaId());
  protected readonly porDefecto = computed(() => this.plantillaId() === PLANTILLA_POR_DEFECTO.id);
  protected readonly plantilla = rxResource({ params: this.plantillaId, stream: ({ params }) => this.servicio.plantilla(params) });
  private readonly predeterminada = toSignal(this.servicio.predeterminada());
  protected readonly esPredeterminada = computed(() => this.predeterminada() === this.plantillaId());
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');

  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    nombre: ['', Validators.required],
    contenido: [PLANTILLA_POR_DEFECTO.contenido, Validators.required],
  });

  constructor() {
    effect(() => {
      const plantilla = this.plantilla.value();
      if (plantilla) this.formulario.setValue({ nombre: plantilla.nombre, contenido: plantilla.contenido });
      if (this.porDefecto()) this.formulario.disable();
    });
  }

  private async hacer(accion: () => Promise<unknown>, mensaje: string) {
    this.ocupado.set(true);
    this.error.set('');
    try {
      await accion();
    } catch (error) {
      console.error(error);
      this.error.set(mensaje);
    } finally {
      this.ocupado.set(false);
    }
  }

  protected guardar() {
    const { nombre, contenido } = this.formulario.getRawValue();
    const datos = { nombre: nombre.trim(), contenido: contenido.trim() };
    return this.hacer(async () => {
      const id = this.plantillaId();
      if (id) await this.servicio.actualizar(id, datos);
      else await this.servicio.crear(datos);
      await this.router.navigateByUrl('/plantillas');
    }, 'No se pudo guardar la plantilla. Probá de nuevo.');
  }

  protected usarComoPredeterminada() {
    return this.hacer(() => this.servicio.elegirPredeterminada(this.plantillaId()!), 'No se pudo elegir la plantilla. Probá de nuevo.');
  }

  // Si era la predeterminada, vuelve a serlo la de por defecto
  protected borrar() {
    if (!confirm('¿Borrar esta plantilla?')) return;
    return this.hacer(async () => {
      if (this.esPredeterminada()) await this.servicio.elegirPredeterminada(PLANTILLA_POR_DEFECTO.id);
      await this.servicio.borrar(this.plantillaId()!);
      await this.router.navigateByUrl('/plantillas');
    }, 'No se pudo borrar la plantilla. Probá de nuevo.');
  }
}

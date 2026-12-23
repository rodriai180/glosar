import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { conOcupado } from '../shared/accion';
import { Conexion } from '../shared/conexion';
import { NoCargo } from '../shared/no-cargo';
import { MENSAJE_GUIA_LARGA } from './guias';
import { GuiasService } from './guias.service';

// Biblioteca de guías clínicas (parte 29): la médica pega el texto o elige un archivo .txt o .md.
// Los títulos de markdown (# ...) marcan las secciones que se citan en las respuestas
@Component({
  selector: 'app-biblioteca',
  imports: [NoCargo, ReactiveFormsModule],
  template: `
    <main class="pagina">
      <h1>Guías clínicas</h1>
      <p class="secundario">
        Las guías en las que se basan las sugerencias y las respuestas «según las guías». Se usan primero las más recientes.
      </p>
      @if (guias.error()) {
        <app-no-cargo texto="No se pudieron cargar las guías." [cargando]="guias.isLoading()" (reintentar)="guias.reload()" />
      }
      <ul class="lista">
        @for (guia of lista(); track guia.id) {
          <li>
            <div>
              <strong>{{ guia.nombre }}</strong>
              <span class="secundario">{{ guia.sociedad }} · {{ guia.anio }} · {{ guia.especialidad }}</span>
            </div>
            <button class="discreto" type="button" [disabled]="ocupado()" (click)="borrar(guia.id, guia.nombre)">Borrar</button>
          </li>
        } @empty {
          @if (!guias.error()) {
            <li class="secundario">{{ lista() ? conexion.siVacio('Todavía no hay guías cargadas.') : 'Cargando...' }}</li>
          }
        }
      </ul>
      <details class="plegable" #cargar>
        <summary>Cargar una guía</summary>
        <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar(archivo, cargar)">
          <label>Nombre <input formControlName="nombre" autocomplete="off" /></label>
          <label>Sociedad <input formControlName="sociedad" placeholder="AHA, ESC..." autocomplete="off" /></label>
          <label>Año <input formControlName="anio" type="number" inputmode="numeric" /></label>
          <label>Especialidad <input formControlName="especialidad" autocomplete="off" /></label>
          <label>Archivo de texto <input #archivo type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" (change)="leer($event)" /></label>
          <label>O pegá acá el texto de la guía <textarea formControlName="texto" rows="10"></textarea></label>
          <button class="boton" type="submit" [disabled]="formulario.invalid || ocupado()">Guardar guía</button>
        </form>
      </details>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </main>
  `,
  styles: `
    .lista li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      justify-content: space-between;
    }
    .lista li:not(.secundario) {
      padding: 0.75rem 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.5rem;
    }
    .lista li div {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class Biblioteca {
  private readonly servicio = inject(GuiasService);
  protected readonly conexion = inject(Conexion);

  protected readonly guias = rxResource({ stream: () => this.servicio.guias() });
  protected readonly lista = computed(() => (this.guias.hasValue() ? this.guias.value() : undefined));
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    nombre: ['', Validators.required],
    sociedad: ['', Validators.required],
    anio: [new Date().getFullYear(), [Validators.required, Validators.min(1950), Validators.max(2100)]],
    especialidad: ['', Validators.required],
    texto: ['', Validators.required],
  });

  protected async leer(evento: Event) {
    this.formulario.controls.texto.setValue(await (evento.target as HTMLInputElement).files![0].text());
  }

  protected guardar(archivo: HTMLInputElement, cargar: HTMLDetailsElement) {
    const { texto, ...datos } = this.formulario.getRawValue();
    return conOcupado(
      this.ocupado,
      this.error,
      async () => {
        await this.servicio.crear(datos, texto);
        this.formulario.reset();
        archivo.value = '';
        cargar.open = false;
      },
      (error) => ((error as Error).message === MENSAJE_GUIA_LARGA ? MENSAJE_GUIA_LARGA : 'No se pudo guardar la guía. Probá de nuevo.'),
    );
  }

  protected borrar(id: string, nombre: string) {
    if (!confirm(`¿Borrar la guía "${nombre}"?`)) return;
    return conOcupado(this.ocupado, this.error, () => this.servicio.borrar(id), 'No se pudo borrar la guía. Probá de nuevo.');
  }
}

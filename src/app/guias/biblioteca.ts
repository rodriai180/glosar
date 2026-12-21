import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { conOcupado } from '../shared/accion';
import { MENSAJE_GUIA_LARGA } from './guias';
import { GuiasService } from './guias.service';

// Biblioteca de guías clínicas (parte 29): la médica pega el texto o elige un archivo .txt o .md.
// Los títulos de markdown (# ...) marcan las secciones que se citan en las respuestas
@Component({
  selector: 'app-biblioteca',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="pagina">
      <a routerLink="/">Volver a pacientes</a>
      <h1>Guías clínicas</h1>
      <p class="secundario">
        La IA responde las preguntas "según las guías" y sugiere en las consultas solo con estas guías, primero las más recientes.
      </p>
      <ul class="lista">
        @for (guia of guias(); track guia.id) {
          <li>
            <div>
              <strong>{{ guia.nombre }}</strong>
              <span class="secundario">{{ guia.sociedad }} · {{ guia.anio }} · {{ guia.especialidad }} · {{ guia.fragmentos }} fragmentos</span>
            </div>
            <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="borrar(guia.id, guia.nombre)">Borrar</button>
          </li>
        } @empty {
          <li class="secundario">Todavía no hay guías cargadas.</li>
        }
      </ul>
      <h2>Cargar una guía</h2>
      <form class="formulario" [formGroup]="formulario" (ngSubmit)="guardar(archivo)">
        <label>Nombre <input formControlName="nombre" autocomplete="off" /></label>
        <label>Sociedad <input formControlName="sociedad" placeholder="AHA, ESC..." autocomplete="off" /></label>
        <label>Año <input formControlName="anio" type="number" inputmode="numeric" /></label>
        <label>Especialidad <input formControlName="especialidad" autocomplete="off" /></label>
        <label>Archivo .txt o .md <input #archivo type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" (change)="leer($event)" /></label>
        <label>Texto <textarea formControlName="texto" rows="10"></textarea></label>
        <button class="boton" type="submit" [disabled]="formulario.invalid || ocupado()">Guardar guía</button>
      </form>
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
    .lista li div {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class Biblioteca {
  private readonly servicio = inject(GuiasService);

  protected readonly guias = toSignal(this.servicio.guias());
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

  protected guardar(archivo: HTMLInputElement) {
    const { texto, ...datos } = this.formulario.getRawValue();
    return conOcupado(
      this.ocupado,
      this.error,
      async () => {
        await this.servicio.crear(datos, texto);
        this.formulario.reset();
        archivo.value = '';
      },
      (error) => ((error as Error).message === MENSAJE_GUIA_LARGA ? MENSAJE_GUIA_LARGA : 'No se pudo guardar la guía. Probá de nuevo.'),
    );
  }

  protected borrar(id: string, nombre: string) {
    if (!confirm(`¿Borrar la guía "${nombre}"?`)) return;
    return conOcupado(this.ocupado, this.error, () => this.servicio.borrar(id), 'No se pudo borrar la guía. Probá de nuevo.');
  }
}

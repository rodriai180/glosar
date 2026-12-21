import { Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ErrorIa } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { Sugerencia } from './guias';
import { GuiasService } from './guias.service';

// Sugerencias clínicas en la consulta abierta (parte 29): se piden con un botón, cada una con su cita a una guía.
// Solo se muestran; no se guardan ni pasan al informe
@Component({
  selector: 'app-sugerencias',
  template: `
    <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="pedir()">
      {{ ocupado() ? 'Buscando en las guías...' : 'Sugerencias según las guías' }}
    </button>
    @if (sugerencias(); as lista) {
      <ul class="lista">
        @for (sugerencia of lista; track $index) {
          <li>
            <strong>Sugerencia según {{ sugerencia.guia }}</strong>
            <span>{{ sugerencia.texto }}</span>
            <span class="secundario">{{ sugerencia.cita }}</span>
          </li>
        } @empty {
          <li class="secundario">Las guías cargadas no tienen sugerencias para lo anotado en esta consulta.</li>
        }
      </ul>
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    .lista li {
      display: flex;
      flex-direction: column;
    }
  `,
})
export class Sugerencias {
  private readonly guias = inject(GuiasService);
  private readonly pacientes = inject(PacientesService);

  readonly pacienteId = input.required<string>();
  // El motivo y las notas de la consulta
  readonly consulta = input.required<string>();

  protected readonly sugerencias = signal<Sugerencia[] | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');

  protected async pedir() {
    this.ocupado.set(true);
    this.error.set('');
    try {
      const seudonimos = await firstValueFrom(this.pacientes.seudonimos(this.pacienteId()));
      this.sugerencias.set(await this.guias.sugerir(this.consulta(), seudonimos));
    } catch (error) {
      console.error(error);
      this.error.set(error instanceof ErrorIa ? error.message : 'No se pudieron obtener las sugerencias. Probá de nuevo.');
    } finally {
      this.ocupado.set(false);
    }
  }
}

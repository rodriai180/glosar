import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { fechaLegible } from '../shared/fechas';
import { RegistroService } from '../registro/registro.service';
import { Adjunto, ConId } from '../shared/modelo';
import { AdjuntosService } from './adjuntos.service';

// Estudios adjuntos del paciente, del más reciente al más antiguo por fecha del estudio (sin fecha, al final)
@Component({
  selector: 'app-lista-adjuntos',
  template: `
    <ul class="lista">
      @for (a of ordenados(); track a.id) {
        <li>
          <strong>{{ a.titulo }}</strong>
          <span class="secundario">{{ a.fechaEstudio ? legible(a.fechaEstudio) : 'Sin fecha' }} · {{ a.tipo === 'pdf' ? 'PDF' : 'Foto' }}</span>
          <button class="boton-secundario" type="button" (click)="ver(a)">Ver</button>
        </li>
      } @empty {
        <li class="secundario">Todavía no hay estudios adjuntos.</li>
      }
    </ul>
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
})
export class ListaAdjuntos {
  private readonly servicio = inject(AdjuntosService);
  private readonly registro = inject(RegistroService);

  readonly pacienteId = input.required<string>();

  private readonly adjuntos = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.servicio.adjuntos(params) });
  protected readonly ordenados = computed(() => [...(this.adjuntos.value() ?? [])].sort((a, b) => (b.fechaEstudio ?? '').localeCompare(a.fechaEstudio ?? '')));
  protected readonly error = signal('');
  protected readonly legible = fechaLegible;

  // Se descifra en el momento y se abre en otra pestaña; queda en el registro de accesos, como ver un paciente.
  // La copia descifrada se libera al minuto (la pestaña ya la cargó)
  protected async ver(adjunto: ConId<Adjunto>) {
    this.error.set('');
    const pestana = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await this.servicio.archivo(this.pacienteId(), adjunto));
      if (pestana) pestana.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      void this.registro.registrar('ver', 'adjunto', adjunto.id, this.pacienteId());
    } catch (error) {
      console.error(error);
      pestana?.close();
      this.error.set('No se pudo abrir el estudio.');
    }
  }
}

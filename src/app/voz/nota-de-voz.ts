import { Component, inject, input, output, signal } from '@angular/core';
import { ErrorIa, IaService, NotaTranscripta } from '../ia/ia.service';
import { Seccion } from '../shared/modelo';
import { Grabadora } from './grabadora';

// Botón para dictar una nota: graba, la IA la transcribe y se emite solo el texto y si pidió cerrar (el audio se descarta)
@Component({
  selector: 'app-nota-de-voz',
  template: `
    @switch (estado()) {
      @case ('grabando') {
        <button class="boton grabando" type="button" (click)="detener()">Detener</button>
      }
      @case ('transcribiendo') {
        <button class="boton-secundario" type="button" disabled>Transcribiendo...</button>
      }
      @default {
        <button class="boton-secundario" type="button" (click)="grabar()">Grabar</button>
      }
    }
    @if (aviso(); as texto) {
      <p role="status" [class.error]="estado() === 'inactiva'">{{ texto }}</p>
    }
  `,
  styles: `
    button {
      white-space: nowrap;
    }
    .grabando {
      background: var(--color-error);
    }
    // El aviso aparece justo encima de la caja de texto
    p {
      position: absolute;
      bottom: 100%;
      left: 0;
      margin: 0;
      font-size: 0.875rem;
      color: var(--color-gray-text);
    }
    .error {
      color: var(--color-error);
    }
  `,
})
export class NotaDeVoz {
  private readonly grabadora = inject(Grabadora);
  private readonly ia = inject(IaService);

  // En una consulta abierta: la transcripción marca además las secciones cubiertas y los pendientes
  readonly secciones = input<Seccion[]>([]);
  readonly transcripta = output<NotaTranscripta>();

  protected readonly estado = signal<'inactiva' | 'grabando' | 'transcribiendo'>('inactiva');
  protected readonly aviso = signal('');

  protected async grabar() {
    this.aviso.set('');
    try {
      await this.grabadora.iniciar();
      this.estado.set('grabando');
      this.aviso.set('Grabando... Tocá Detener cuando termines.');
    } catch (error) {
      console.error(error);
      this.aviso.set(
        (error as DOMException).name === 'NotAllowedError'
          ? 'No hay permiso para usar el micrófono. Habilitalo en la configuración del navegador.'
          : 'No se pudo usar el micrófono.',
      );
    }
  }

  protected async detener() {
    this.estado.set('transcribiendo');
    this.aviso.set('Transcribiendo la nota de voz...');
    try {
      const nota = await this.ia.transcribir(await this.grabadora.detener(), this.secciones());
      if (!nota.texto && !nota.cerrar) throw new ErrorIa('No se entendió el audio. Probá de nuevo.');
      this.transcripta.emit(nota);
      this.aviso.set('');
    } catch (error) {
      console.error(error);
      this.aviso.set(error instanceof ErrorIa ? error.message : 'No se pudo transcribir la nota de voz.');
    }
    this.estado.set('inactiva');
  }
}

import { booleanAttribute, Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { ErrorIa, IaService, NotaTranscripta } from '../ia/ia.service';
import { Seccion } from '../shared/modelo';
import { Grabadora } from './grabadora';

export const MENSAJE_SIN_MICROFONO =
  'Glosar no tiene permiso para usar el micrófono. Para darlo, tocá el candado al lado de la dirección y elegí Permitir; ' +
  'en el iPhone, en Ajustes > Safari > Micrófono. Mientras tanto, podés escribir la nota.';

// Botón para dictar una nota: graba, la IA la transcribe y se emite solo el texto y si pidió cerrar.
// R8: el audio vive solo en memoria. Si la transcripción falla se guarda ahí para reintentar sin volver a grabar,
// y se descarta al transcribir bien o al tocar Descartar
@Component({
  selector: 'app-nota-de-voz',
  host: { '[class.principal]': 'principal()' },
  template: `
    @switch (estado()) {
      @case ('grabando') {
        <button class="boton grabando" type="button" (click)="detener()">
          <span class="punto" aria-hidden="true"></span> Detener <span class="tiempo">{{ tiempo() }}</span>
        </button>
      }
      @case ('transcribiendo') {
        <button class="boton-secundario" type="button" disabled>Transcribiendo...</button>
      }
      @case ('fallo') {
        <button type="button" [class]="claseBoton()" (click)="transcribir()">Reintentar</button>
      }
      @default {
        <!-- Donde no es la acción principal es solo el micrófono, para no achicar la caja de texto -->
        <button type="button" [class]="claseBoton()" [attr.aria-label]="principal() ? null : 'Grabar nota de voz'" [disabled]="estado() === 'iniciando'" (click)="grabar()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
          @if (principal()) {
            Grabar
          }
        </button>
      }
    }
    @if (aviso(); as texto) {
      <div class="aviso" role="status" [class.error]="estado() === 'fallo' || sinMicrofono()">
        <p>{{ texto }}</p>
        @if (sinMicrofono()) {
          <button class="boton-secundario" type="button" (click)="escribir.emit()">Escribir la nota</button>
        } @else if (estado() === 'fallo') {
          <!-- Arriba y no al lado de Reintentar: en 360 px no entran tres botones en la fila -->
          <button class="boton-secundario" type="button" (click)="descartar()">Descartar la grabación</button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      gap: 0.5rem;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      white-space: nowrap;
    }
    svg {
      width: 1.25rem;
      height: 1.25rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
    }
    // La acción principal de la consulta: grande, a lo ancho, al alcance del pulgar
    :host(.principal) {
      flex: 1;
    }
    :host(.principal) button {
      flex: 1;
      min-height: 3.5rem;
      font-size: 1.125rem;
      font-weight: 600;
    }
    .grabando {
      background: var(--color-error);
      border-color: var(--color-error);
    }
    .punto {
      width: 0.75rem;
      height: 0.75rem;
      background: var(--color-surface);
      border-radius: 50%;
      animation: latido 1s ease-in-out infinite;
    }
    .tiempo {
      font-variant-numeric: tabular-nums;
    }
    @keyframes latido {
      50% {
        opacity: 0.3;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .punto {
        animation: none;
      }
    }
    // El aviso aparece justo encima de los botones, sin moverlos
    .aviso {
      position: absolute;
      bottom: 100%;
      left: 0;
      right: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.5rem;
      padding: 0.5rem 0;
      background: var(--color-background);
      color: var(--color-gray-text);
    }
    .aviso p {
      margin: 0;
    }
    :host(.principal) .aviso button {
      flex: none;
      min-height: 44px;
      padding-block: 0;
      font-size: 1rem;
      font-weight: 400;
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
  readonly principal = input(false, { transform: booleanAttribute });
  // Solo es el botón destacado donde es la acción principal; en otro chat, Enviar lo es
  protected readonly claseBoton = computed(() => (this.principal() ? 'boton' : 'boton-secundario'));
  readonly transcripta = output<NotaTranscripta>();
  // Sin micrófono, la médica elige escribir
  readonly escribir = output<void>();

  protected readonly estado = signal<'inactiva' | 'iniciando' | 'grabando' | 'transcribiendo' | 'fallo'>('inactiva');
  protected readonly aviso = signal('');
  protected readonly sinMicrofono = signal(false);
  private readonly segundos = signal(0);
  protected readonly tiempo = computed(() => `${Math.floor(this.segundos() / 60)}:${String(this.segundos() % 60).padStart(2, '0')}`);
  readonly grabando = computed(() => this.estado() === 'grabando');
  // Salir ahora perdería lo grabado
  readonly conAudio = computed(() => !['inactiva', 'iniciando'].includes(this.estado()));

  private audio?: Blob;
  // Cancelar cambia el número: un permiso de micrófono que llega después ya no empieza a grabar
  private intento = 0;
  private reloj?: ReturnType<typeof setInterval>;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelar());
  }

  protected async grabar() {
    this.aviso.set('');
    this.sinMicrofono.set(false);
    const intento = ++this.intento;
    const sigue = () => this.intento === intento;
    this.estado.set('iniciando');
    try {
      await this.grabadora.iniciar(sigue);
      if (!sigue()) return;
      this.estado.set('grabando');
      this.aviso.set('Grabando... Tocá Detener cuando termines.');
      this.segundos.set(0);
      this.reloj = setInterval(() => this.segundos.update((s) => s + 1), 1000);
    } catch (error) {
      console.error(error);
      if (!sigue()) return;
      this.estado.set('inactiva');
      const sinPermiso = (error as DOMException).name === 'NotAllowedError';
      this.sinMicrofono.set(sinPermiso);
      this.aviso.set(sinPermiso ? MENSAJE_SIN_MICROFONO : 'No se pudo usar el micrófono. Podés escribir la nota.');
    }
  }

  protected async detener() {
    clearInterval(this.reloj);
    this.estado.set('transcribiendo');
    try {
      this.audio = await this.grabadora.detener();
    } catch (error) {
      console.error(error);
      this.estado.set('inactiva');
      this.aviso.set('No se pudo terminar la grabación. Probá de nuevo o escribí la nota.');
      return;
    }
    await this.transcribir();
  }

  protected async transcribir() {
    this.estado.set('transcribiendo');
    this.aviso.set('Transcribiendo la nota de voz...');
    try {
      const nota = await this.ia.transcribir(this.audio!, this.secciones());
      if (!nota.texto && !nota.cerrar) throw new ErrorIa('No se entendió el audio.');
      this.descartar();
      this.transcripta.emit(nota);
    } catch (error) {
      console.error(error);
      this.estado.set('fallo');
      const motivo = error instanceof ErrorIa ? error.message : 'No se pudo transcribir la nota de voz.';
      this.aviso.set(`${motivo} La grabación no se perdió.`);
    }
  }

  // Corta la grabación en curso, o la que está por empezar, y la tira: al cerrar el chat o irse de la pantalla el micrófono
  // no puede quedar abierto
  cancelar() {
    this.intento++;
    if (this.estado() === 'iniciando') this.estado.set('inactiva');
    if (!this.grabando()) return;
    clearInterval(this.reloj);
    this.descartar();
    this.grabadora.detener().catch((error) => console.error(error));
  }

  protected descartar() {
    this.audio = undefined;
    this.estado.set('inactiva');
    this.aviso.set('');
  }
}

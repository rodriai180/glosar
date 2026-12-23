import { Component, computed, effect, ElementRef, inject, linkedSignal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { filter } from 'rxjs';
import { SesionService } from '../auth/sesion.service';
import { ClaveService } from '../cifrado/clave.service';
import { MENSAJE_SALIR_GRABANDO } from '../consultas/salir-grabando';
import { Barra } from '../shared/barra';
import { Asistente } from './asistente';

// El asistente, a mano en todas las pantallas con barra: una burbuja abajo a la derecha que abre su chat flotante.
// Es un <dialog> modal también en escritorio: con el resto de la pantalla quieto no se puede tocar otro Grabar mientras se
// graba el pedido (el grabador es uno solo). Lo cierran "Cerrar", tocar afuera, Escape y el botón atrás de Android.
// Cerrado sigue montado: la conversación, lo escrito y un audio sin transcribir no se pierden
@Component({
  selector: 'app-burbuja',
  imports: [Asistente],
  host: { '(window:beforeunload)': 'alCerrarPestana($event)' },
  template: `
    @if (activa()) {
      @if (!barra.oculta()) {
        <button type="button" class="burbuja" aria-label="Asistente" title="Asistente" aria-haspopup="dialog" [attr.aria-expanded]="abierto()" (click)="abrir()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
        </button>
      }
      <dialog #ventana aria-labelledby="titulo-asistente" (click)="tocarFondo($event)" (cancel)="cancelar($event)" (close)="abierto.set(false)">
        <div class="titulo">
          <h2 id="titulo-asistente">Asistente</h2>
          <button type="button" class="discreto" (click)="cerrar()">Cerrar</button>
        </div>
        <div #contenido class="contenido">
          <!-- Se descarga aparte, para no agrandar la carga inicial -->
          @defer (when abierto(); prefetch on idle) {
            <app-asistente #asistente [abierto]="abierto()" />
          } @placeholder {
            <p class="secundario">Cargando...</p>
          } @error {
            <p class="error">No se pudo abrir el asistente. Cerrá la app y volvé a abrirla con conexión.</p>
          }
        </div>
      </dialog>
    }
  `,
  styles: `
    .burbuja {
      position: fixed;
      right: calc(1rem + env(safe-area-inset-right, 0px));
      bottom: calc(var(--fijo-abajo) + 0.75rem + var(--sobre-burbuja));
      z-index: 6;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 3.5rem;
      height: 3.5rem;
      padding: 0;
      color: var(--color-surface);
      background: var(--color-primary);
      border: 0;
      border-radius: 50%;
      box-shadow: 0 2px 8px rgb(0 0 0 / 30%);
      cursor: pointer;
    }
    svg {
      width: 1.75rem;
      height: 1.75rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linejoin: round;
    }
    /* Celular: casi toda la pantalla, desde abajo de la franja del Menú */
    dialog {
      /* Adentro no hay barra: Grabar se apoya en el borde de la ventana */
      --fijo-abajo: 0px;
      --burbuja: 0px;
      position: fixed;
      inset: calc(var(--fijo-arriba) + 0.5rem) 0 0 0;
      width: 100%;
      max-width: none;
      height: auto;
      max-height: none;
      margin: 0;
      padding: 0 0 env(safe-area-inset-bottom);
      color: inherit;
      background: var(--color-background);
      border: 0;
      border-radius: 1rem 1rem 0 0;
      overflow: hidden;
    }
    dialog[open] {
      display: flex;
      flex-direction: column;
    }
    dialog::backdrop {
      background: rgb(15 42 51 / 40%);
    }
    .titulo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 1rem;
      background: var(--color-surface);
      border-bottom: 1px solid var(--color-border);
    }
    h2 {
      margin: 0;
      font-size: 1.25rem;
    }
    .contenido {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      padding: 0.75rem 1rem 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    @media (min-width: 768px) {
      dialog {
        /* En la esquina de la burbuja, tapándola */
        inset: auto 1rem 0.75rem auto;
        width: 24rem;
        height: min(36rem, 100dvh - var(--fijo-arriba) - 1.5rem);
        padding-bottom: 0;
        border: 1px solid var(--color-border);
        border-radius: 1rem;
        box-shadow: 0 8px 32px rgb(0 0 0 / 25%);
      }
      dialog::backdrop {
        background: transparent;
      }
    }
    /* Con el teclado abierto, igual que la barra */
    @media (max-width: 767.98px) {
      :host-context(body:has(.barra.escribiendo)) .burbuja {
        display: none;
      }
    }
  `,
})
export class Burbuja {
  private readonly sesion = inject(SesionService);
  private readonly clave = inject(ClaveService);
  protected readonly barra = inject(Barra);
  private readonly ventana = viewChild<ElementRef<HTMLDialogElement>>('ventana');
  private readonly contenido = viewChild<ElementRef<HTMLElement>>('contenido');
  // Por nombre y no por clase: nombrar la clase en el código la metería en la carga inicial
  private readonly asistente = viewChild<Asistente>('asistente');

  protected readonly activa = computed(() => !!this.sesion.usuario() && !!this.sesion.habilitado() && !!this.clave.clave());
  // Al salir o bloquearse la clave la ventana desaparece con todo: vuelve cerrada
  protected readonly abierto = linkedSignal({ source: this.activa, computation: () => false });

  constructor() {
    // Cerrada nunca graba, tampoco si el permiso del micrófono llega después de cerrarla
    effect(() => {
      if (!this.abierto()) this.asistente()?.cancelarGrabacion();
    });
    // La orden lleva a otra pantalla, o el botón atrás del navegador. Si está grabando, sigue abierta: no se pierde lo grabado
    inject(Router)
      .events.pipe(filter((evento) => evento instanceof NavigationStart), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.asistente()?.grabando()) this.ventana()?.nativeElement.close();
      });
  }

  protected abrir() {
    this.ventana()!.nativeElement.showModal();
    this.abierto.set(true);
    // Una ventana escondida pierde dónde estaba: vuelve al último mensaje
    const contenido = this.contenido()!.nativeElement;
    contenido.scrollTop = contenido.scrollHeight;
  }

  protected cerrar() {
    if (this.puedeCerrar()) this.ventana()!.nativeElement.close();
  }

  // Escape y el botón atrás de Android
  protected cancelar(evento: Event) {
    if (!this.puedeCerrar()) evento.preventDefault();
  }

  // Un toque en el fondo llega al <dialog> mismo; uno en la ventana, a sus elementos
  protected tocarFondo(evento: MouseEvent) {
    if (evento.target === this.ventana()!.nativeElement) this.cerrar();
  }

  protected alCerrarPestana(evento: Event) {
    if (this.asistente()?.grabando()) evento.preventDefault();
  }

  private puedeCerrar() {
    return !this.asistente()?.grabando() || confirm(MENSAJE_SALIR_GRABANDO);
  }
}

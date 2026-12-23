import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { SesionService } from '../auth/sesion.service';
import { ClaveService } from '../cifrado/clave.service';
import { IndicadorUso } from '../ia/indicador-uso';
import { Barra } from './barra';

export type Destino = 'pacientes' | 'agenda' | 'asistente' | 'menu';

// El destino de la barra al que pertenece una ruta; lo que no es de los tres principales está en el Menú
export function destinoDe(url: string): Destino {
  const ruta = url.split(/[?#]/)[0];
  if (ruta === '/' || ruta.startsWith('/pacientes')) return 'pacientes';
  if (ruta.startsWith('/agenda')) return 'agenda';
  if (ruta.startsWith('/asistente')) return 'asistente';
  return 'menu';
}

// Celular: barra inferior fija con los tres destinos y, arriba a la izquierda, el Menú en su franja. Escritorio: los destinos en una
// barra superior y el Menú siempre a la vista, en una barra lateral fija a la izquierda. Solo con sesión, acceso y la clave abierta.
// En el celular el Menú es un <dialog> modal: recibe el foco al abrirse y lo cierran Escape y el botón atrás de Android (nativo),
// "Cerrar" (en el iPhone instalado no hay botón atrás), tocar afuera y cualquier navegación
@Component({
  selector: 'app-navegacion',
  imports: [IndicadorUso, NgTemplateOutlet, RouterLink, RouterLinkActive],
  host: { '[class.con-barra]': 'visible()', '(document:focusin)': 'foco($event)', '(document:focusout)': 'escribiendo.set(false)' },
  template: `
    @if (visible()) {
      <nav class="barra" [class.escribiendo]="escribiendo()" aria-label="Principal">
        <a routerLink="/" [class.actual]="destino() === 'pacientes'" [attr.aria-current]="destino() === 'pacientes' ? 'page' : null">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>
          Pacientes
        </a>
        <a routerLink="/agenda" [class.actual]="destino() === 'agenda'" [attr.aria-current]="destino() === 'agenda' ? 'page' : null">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
          Agenda
        </a>
        <a routerLink="/asistente" [class.actual]="destino() === 'asistente'" [attr.aria-current]="destino() === 'asistente' ? 'page' : null">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
          Asistente
        </a>
        <button type="button" class="boton-menu" aria-haspopup="dialog" [attr.aria-expanded]="menuAbierto()" [class.actual]="destino() === 'menu'" (click)="abrirMenu()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          Menú
        </button>
      </nav>
      <dialog #menu aria-labelledby="titulo-menu" (click)="tocarFondo($event)" (close)="menuAbierto.set(false)">
        <div class="panel">
          <div class="titulo">
            <h2 id="titulo-menu">Menú</h2>
            <button type="button" class="cerrar" (click)="cerrarMenu()">Cerrar</button>
          </div>
          <ng-container [ngTemplateOutlet]="contenido" />
        </div>
      </dialog>
      <aside class="lateral panel" aria-label="Menú">
        <h2>Menú</h2>
        <ng-container [ngTemplateOutlet]="contenido" />
      </aside>
    }
    <ng-template #contenido>
      <ul>
        @for (fila of filas; track fila.ruta) {
          <li><a [routerLink]="fila.ruta" routerLinkActive="actual" ariaCurrentWhenActive="page" (click)="cerrarMenu()">{{ fila.texto }}</a></li>
        }
      </ul>
      <p><app-indicador-uso /></p>
      <button type="button" (click)="sesion.cerrarSesion()">Cerrar sesión</button>
    </ng-template>
  `,
  styles: `
    .barra {
      position: fixed;
      inset: auto 0 0 0;
      z-index: 10;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      padding-bottom: env(safe-area-inset-bottom);
      background: var(--color-surface);
      border-top: 1px solid var(--color-border);
    }
    /* Con el teclado abierto se esconden los destinos de abajo; el Menú, arriba, queda */
    .barra.escribiendo {
      padding: 0;
      border: 0;
    }
    .barra.escribiendo a {
      display: none;
    }
    .barra a,
    .barra button {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.125rem;
      min-height: 4rem;
      padding: 0.25rem;
      font: inherit;
      font-size: 0.875rem;
      color: var(--color-gray-text);
      text-decoration: none;
      background: none;
      border: 0;
      border-top: 3px solid transparent;
      cursor: pointer;
    }
    .barra .actual {
      color: var(--color-secondary);
      font-weight: 700;
      border-top-color: var(--color-accent);
    }
    svg {
      width: 1.5rem;
      height: 1.5rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    dialog {
      width: min(80%, 22rem);
      max-width: none;
      height: 100%;
      max-height: none;
      margin: 0 auto 0 0;
      padding: 0;
      border: 0;
      background: var(--color-surface);
    }
    dialog::backdrop {
      background: rgb(15 42 51 / 40%);
    }
    .panel {
      min-height: 100%;
      padding: calc(1rem + env(safe-area-inset-top)) 1rem calc(1rem + env(safe-area-inset-bottom));
    }
    .titulo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.5rem;
    }
    h2 {
      margin: 0;
    }
    .cerrar {
      min-width: 44px;
      min-height: 44px;
      padding: 0 0.75rem;
      font: inherit;
      color: var(--color-primary);
      font-weight: 600;
      background: none;
      border: 1px solid var(--color-primary);
      border-radius: 0.5rem;
      cursor: pointer;
    }
    .panel a.actual {
      color: var(--color-secondary);
      font-weight: 700;
      border-left: 3px solid var(--color-accent);
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .panel a,
    .panel > button {
      display: flex;
      align-items: center;
      width: 100%;
      min-height: 3.5rem;
      padding: 0 0.5rem;
      font: inherit;
      font-size: 1.125rem;
      color: var(--color-headings);
      text-decoration: none;
      text-align: left;
      background: none;
      border: 0;
      border-bottom: 1px solid var(--color-border);
      cursor: pointer;
    }
    .panel > button {
      color: var(--color-primary);
      font-weight: 600;
      border-bottom: 0;
    }
    .panel p {
      margin: 0;
      padding: 1rem 0.5rem;
    }
    @media (max-width: 767.98px) {
      /* El lugar que ocupa la franja del Menú, que es fija (--franja-menu, src/styles.scss) */
      :host(.con-barra) {
        display: block;
        height: var(--franja-menu);
      }
      .barra::before,
      .barra .boton-menu {
        position: fixed;
        top: calc(env(safe-area-inset-top, 0px) + var(--banda));
        left: 0;
        height: var(--franja-menu);
      }
      .barra::before {
        content: '';
        right: 0;
        background: var(--color-surface);
        border-bottom: 1px solid var(--color-border);
      }
      .barra .boton-menu {
        flex-direction: row;
        gap: 0.5rem;
        min-height: 0;
        padding: 0 1rem;
        margin-left: env(safe-area-inset-left);
        font-size: 1rem;
        border: 0;
      }
      .lateral {
        display: none;
      }
    }
    @media (min-width: 768px) {
      .barra .boton-menu {
        display: none;
      }
      .lateral {
        position: fixed;
        inset: 0 auto 0 0;
        z-index: 10;
        width: var(--lateral);
        overflow-y: auto;
        padding-left: calc(1rem + env(safe-area-inset-left, 0px));
        background: var(--color-surface);
        border-right: 1px solid var(--color-border);
      }
      .lateral h2 {
        margin-bottom: 0.5rem;
      }
      .barra {
        position: sticky;
        inset: var(--banda) 0 auto 0;
        display: flex;
        gap: 0.5rem;
        padding-bottom: 0;
        border-top: 0;
        border-bottom: 1px solid var(--color-border);
      }
      .barra.escribiendo {
        border-bottom: 1px solid var(--color-border);
      }
      .barra.escribiendo a {
        display: flex;
      }
      .barra a {
        min-height: 3.5rem;
        padding: 0 1rem;
        font-size: 1rem;
        border-top: 0;
        border-bottom: 3px solid transparent;
      }
      /* Los íconos son para el celular */
      .barra svg {
        display: none;
      }
      .barra .actual {
        border-bottom-color: var(--color-accent);
      }
    }
  `,
})
export class Navegacion {
  protected readonly sesion = inject(SesionService);
  private readonly clave = inject(ClaveService);
  private readonly barra = inject(Barra);
  private readonly router = inject(Router);
  private readonly menu = viewChild<ElementRef<HTMLDialogElement>>('menu');

  protected readonly filas = [
    { ruta: '/importar', texto: 'Importar paciente' },
    { ruta: '/plantillas', texto: 'Plantillas de informe' },
    { ruta: '/guias', texto: 'Guías clínicas' },
    { ruta: '/configuracion', texto: 'Configuración' },
    { ruta: '/registro', texto: 'Registro de accesos' },
  ];
  protected readonly menuAbierto = signal(false);
  // Con el teclado abierto la barra se esconde en el celular, para no tapar el campo
  protected readonly escribiendo = signal(false);
  protected readonly visible = computed(
    () => !!this.sesion.usuario() && !!this.sesion.habilitado() && !!this.clave.clave() && !this.barra.oculta(),
  );
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((evento) => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly destino = computed(() => destinoDe(this.url()));

  constructor() {
    // El botón atrás del navegador y cualquier otra navegación cierran el menú
    this.router.events.pipe(filter((evento) => evento instanceof NavigationStart), takeUntilDestroyed())
      .subscribe(() => {
        this.cerrarMenu();
        // La pantalla que se va se lleva el campo enfocado sin avisar (no hay focusout): la barra tiene que volver
        this.escribiendo.set(false);
      });
  }

  protected abrirMenu() {
    this.menu()!.nativeElement.showModal();
    this.menuAbierto.set(true);
  }

  protected cerrarMenu() {
    this.menu()?.nativeElement.close();
  }

  // Un toque en el fondo oscuro llega al <dialog> mismo; uno en el panel, a sus elementos
  protected tocarFondo(evento: MouseEvent) {
    if (evento.target === this.menu()!.nativeElement) this.cerrarMenu();
  }

  protected foco(evento: FocusEvent) {
    const campo = evento.target as HTMLElement;
    const esTexto =
      campo.tagName === 'TEXTAREA' ||
      campo.tagName === 'SELECT' ||
      (campo.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes((campo as HTMLInputElement).type));
    this.escribiendo.set(esTexto);
  }
}

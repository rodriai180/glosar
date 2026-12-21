import { Component, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Imagenes, Rectangulo } from './imagen';

// Paso obligatorio antes de guardar o mandar una foto: la médica arrastra sobre el nombre, la CI y todo dato
// identificable para taparlo. Solo sale la versión tapada
@Component({
  selector: 'app-tapar',
  template: `
    <p>Tapá el nombre, la cédula y cualquier dato del paciente: arrastrá el dedo sobre cada zona.</p>
    <canvas
      #lienzo
      (pointerdown)="empezar($event)"
      (pointermove)="mover($event)"
      (pointerup)="terminar()"
      (pointercancel)="terminar()"
    ></canvas>
    <div class="acciones">
      <button class="boton-secundario" type="button" [disabled]="!zonas().length" (click)="deshacer()">Deshacer</button>
      <button class="boton-secundario" type="button" (click)="cancelar.emit()">Cancelar</button>
      <button class="boton" type="button" (click)="listo()">Listo, ya está tapado</button>
    </div>
  `,
  styles: `
    canvas {
      width: 100%;
      touch-action: none;
      border: 1px solid var(--color-border);
      border-radius: 0.5rem;
    }
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class Tapar {
  private readonly imagenes = inject(Imagenes);
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');

  // La foto ya reducida
  readonly foto = input.required<HTMLCanvasElement>();
  readonly tapada = output<Blob>();
  readonly cancelar = output<void>();

  protected readonly zonas = signal<Rectangulo[]>([]);
  private readonly actual = signal<Rectangulo | null>(null);
  private inicio: { x: number; y: number } | null = null;

  constructor() {
    effect(() => {
      const foto = this.foto();
      const lienzo = this.lienzo().nativeElement;
      Object.assign(lienzo, { width: foto.width, height: foto.height });
      const contexto = lienzo.getContext('2d');
      if (!contexto) return;
      contexto.drawImage(foto, 0, 0);
      contexto.fillStyle = '#000';
      for (const { x, y, ancho, alto } of [...this.zonas(), ...(this.actual() ? [this.actual()!] : [])]) contexto.fillRect(x, y, ancho, alto);
    });
  }

  // De la posición en pantalla a píxeles de la foto
  private punto(evento: PointerEvent) {
    const lienzo = this.lienzo().nativeElement;
    const caja = lienzo.getBoundingClientRect();
    return { x: ((evento.clientX - caja.left) * lienzo.width) / caja.width, y: ((evento.clientY - caja.top) * lienzo.height) / caja.height };
  }

  protected empezar(evento: PointerEvent) {
    this.lienzo().nativeElement.setPointerCapture(evento.pointerId);
    this.inicio = this.punto(evento);
  }

  protected mover(evento: PointerEvent) {
    if (!this.inicio) return;
    const { x, y } = this.punto(evento);
    this.actual.set({ x: Math.min(x, this.inicio.x), y: Math.min(y, this.inicio.y), ancho: Math.abs(x - this.inicio.x), alto: Math.abs(y - this.inicio.y) });
  }

  protected terminar() {
    const zona = this.actual();
    if (zona && zona.ancho > 2 && zona.alto > 2) this.zonas.update((zonas) => [...zonas, zona]);
    this.actual.set(null);
    this.inicio = null;
  }

  protected deshacer() {
    this.zonas.update((zonas) => zonas.slice(0, -1));
  }

  protected async listo() {
    this.tapada.emit(await this.imagenes.tapada(this.foto(), this.zonas()));
  }
}

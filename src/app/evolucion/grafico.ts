import { Component, computed, input } from '@angular/core';
import { fechaLegible } from '../shared/fechas';
import { Punto, valorLegible } from './evolucion';

const ANCHO = 320;
const ALTO = 160;
const MARGEN = 24;

// Gráfico de línea de un estudio en el tiempo: el eje x es la fecha (proporcional) y el y, el valor
@Component({
  selector: 'app-grafico',
  template: `
    <svg [attr.viewBox]="'0 0 ' + ancho + ' ' + alto" role="img" [attr.aria-label]="'Gráfico de ' + titulo()">
      <line class="eje" [attr.x1]="margen" [attr.y1]="alto - margen" [attr.x2]="ancho - margen" [attr.y2]="alto - margen" />
      <polyline [attr.points]="linea()" />
      @for (p of marcas(); track $index) {
        <circle [attr.cx]="p.x" [attr.cy]="p.y" r="3" />
        <text class="valor" [attr.x]="p.x" [attr.y]="p.y - 8">{{ p.valor }}</text>
      }
      <text class="fecha" [attr.x]="margen" [attr.y]="alto - 6">{{ desde() }}</text>
      <text class="fecha fin" [attr.x]="ancho - margen" [attr.y]="alto - 6">{{ hasta() }}</text>
    </svg>
  `,
  styles: `
    svg {
      width: 100%;
      max-width: 32rem;
    }
    polyline {
      fill: none;
      stroke: var(--color-primary);
      stroke-width: 2;
    }
    circle {
      fill: var(--color-primary);
    }
    .eje {
      stroke: var(--color-border);
    }
    text {
      font-size: 10px;
      fill: var(--color-gray-text);
      text-anchor: middle;
    }
    .fecha {
      text-anchor: start;
    }
    .fecha.fin {
      text-anchor: end;
    }
  `,
})
export class Grafico {
  readonly titulo = input.required<string>();
  readonly puntos = input.required<Punto[]>();

  protected readonly ancho = ANCHO;
  protected readonly alto = ALTO;
  protected readonly margen = MARGEN;

  protected readonly marcas = computed(() => {
    const puntos = this.puntos();
    const tiempos = puntos.map((p) => Date.parse(p.fecha));
    const valores = puntos.map((p) => p.valor);
    const [t0, t1] = [Math.min(...tiempos), Math.max(...tiempos)];
    const [v0, v1] = [Math.min(...valores), Math.max(...valores)];
    // Con un solo punto (o todos iguales) queda en el medio
    const x = (t: number) => (t1 === t0 ? ANCHO / 2 : MARGEN + ((t - t0) / (t1 - t0)) * (ANCHO - 2 * MARGEN));
    const y = (v: number) => (v1 === v0 ? ALTO / 2 : ALTO - MARGEN - ((v - v0) / (v1 - v0)) * (ALTO - 3 * MARGEN));
    return puntos.map((p, i) => ({ x: x(tiempos[i]), y: y(p.valor), valor: valorLegible(p.valor) }));
  });

  protected readonly linea = computed(() => this.marcas().map((p) => `${p.x},${p.y}`).join(' '));
  protected readonly desde = computed(() => fechaLegible(this.puntos()[0].fecha));
  protected readonly hasta = computed(() => fechaLegible(this.puntos().at(-1)!.fecha));
}

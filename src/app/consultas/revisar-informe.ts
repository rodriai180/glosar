import { Component, computed, input, linkedSignal, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ESCALAS, resultado } from '../plantillas/escalas';
import { InformeCampo, InformeSeccion } from '../shared/modelo';
import { camposConDatos } from './secciones';

// Revisión del informe por secciones, antes de confirmarlo. Cada sección se lee como quedaría y se toca para corregirla:
// texto, listas (un dato por línea) y escalas ítem por ítem. El puntaje de cada escala se recalcula con cada respuesta
@Component({
  selector: 'app-revisar-informe',
  imports: [FormsModule],
  template: `
    @for (seccion of secciones(); track $index; let i = $index) {
      @if (!corrigiendo().includes(i)) {
        <button type="button" class="seccion" (click)="corregir(i)">
          <span class="titulo">{{ seccion.titulo }}</span>
          @for (linea of lineas()[i]; track $index) {
            <span class="linea">{{ linea }}</span>
          } @empty {
            <span class="secundario">Sin datos</span>
          }
          <span class="tocar">Tocá para corregir</span>
        </button>
      } @else {
        <fieldset>
          <legend>{{ seccion.titulo }}</legend>
          @for (campo of seccion.campos; track $index; let j = $index) {
            @if (campo.tipo === 'escala') {
              <details>
                <summary>{{ campo.nombre }} · {{ resultado(campo.escala, campo.valor) }}</summary>
                @for (item of escalas[campo.escala].items; track $index; let k = $index) {
                  <label>
                    {{ item.texto }}
                    <select [name]="'item-' + i + '-' + j + '-' + k" [ngModel]="campo.valor[k] ?? ''" (ngModelChange)="cambiarItem(i, j, k, $event)">
                      <option value="">Sin evaluar</option>
                      @for (opcion of item.opciones; track opcion.valor) {
                        <option [value]="opcion.valor">{{ opcion.texto }}</option>
                      }
                    </select>
                  </label>
                }
              </details>
            } @else if (campo.tipo === 'lista') {
              <label>
                {{ campo.nombre }} (un dato por línea)
                <textarea [name]="'campo-' + i + '-' + j" rows="3" [ngModel]="campo.valor.join('\\n')" (ngModelChange)="cambiar(i, j, $event.split('\\n'))"></textarea>
              </label>
            } @else {
              <label>
                @if (seccion.campos.length > 1) {
                  {{ campo.nombre }}
                }
                <textarea [name]="'campo-' + i + '-' + j" rows="3" placeholder="Sin datos" [ngModel]="campo.valor" (ngModelChange)="cambiar(i, j, $event)"></textarea>
              </label>
            }
          }
          <button class="boton-secundario" type="button" (click)="listo(i)">Listo</button>
        </fieldset>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    /* Borde punteado: es un borrador hasta que la médica confirma (R9) */
    .seccion {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      width: 100%;
      padding: 0.75rem 1rem;
      font: inherit;
      color: inherit;
      text-align: left;
      background: var(--color-surface);
      border: 1px dashed var(--color-aviso);
      border-radius: 0.75rem;
      cursor: pointer;
    }
    .titulo {
      font-weight: 600;
    }
    .linea {
      white-space: pre-wrap;
    }
    .tocar {
      color: var(--color-primary);
      font-size: 0.875rem;
    }
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    legend {
      font-weight: 600;
    }
    details label {
      margin-top: 0.5rem;
    }
  `,
})
export class RevisarInforme {
  readonly secciones = model.required<InformeSeccion[]>();

  // Cambia cuando el informe se arma de nuevo: las correcciones abiertas eran del anterior
  readonly armado = input(0);

  protected readonly corrigiendo = linkedSignal<number, number[]>({ source: this.armado, computation: () => [] });
  // Cada sección en texto, como queda en el informe; los campos vacíos no se muestran
  protected readonly lineas = computed(() => this.secciones().map((seccion) => camposConDatos(seccion).map((c) => (c.conNombre ? `${c.nombre}: ${c.texto}` : c.texto))));
  protected readonly escalas = ESCALAS;
  protected readonly resultado = resultado;

  protected corregir(i: number) {
    this.corrigiendo.update((lista) => [...lista, i]);
  }

  protected listo(i: number) {
    this.corrigiendo.update((lista) => lista.filter((j) => j !== i));
  }

  protected cambiar(i: number, j: number, valor: InformeCampo['valor']) {
    this.secciones.update((secciones) =>
      secciones.map((seccion, si) => (si !== i ? seccion : { ...seccion, campos: seccion.campos.map((campo, cj) => (cj !== j ? campo : ({ ...campo, valor } as InformeCampo))) })),
    );
  }

  protected cambiarItem(i: number, j: number, k: number, valor: string) {
    const respuestas = [...(this.secciones()[i].campos[j].valor as (number | null)[])];
    respuestas[k] = valor === '' ? null : Number(valor);
    this.cambiar(i, j, respuestas);
  }
}

// Al confirmar: sin espacios de más ni líneas vacías en las listas
export function limpiar(secciones: InformeSeccion[]): InformeSeccion[] {
  return secciones.map((seccion) => ({
    ...seccion,
    campos: seccion.campos.map((campo): InformeCampo => {
      if (campo.tipo === 'texto') return { ...campo, valor: campo.valor.trim() };
      if (campo.tipo === 'lista') return { ...campo, valor: campo.valor.map((v) => v.trim()).filter(Boolean) };
      return campo;
    }),
  }));
}

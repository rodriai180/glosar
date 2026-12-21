import { Component, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ESCALAS, resultado } from '../plantillas/escalas';
import { InformeCampo, InformeSeccion } from '../shared/modelo';

// Revisión del informe por secciones, antes de confirmarlo: texto, listas (un dato por línea) y escalas ítem por ítem.
// El puntaje de cada escala se recalcula con cada respuesta
@Component({
  selector: 'app-revisar-informe',
  imports: [FormsModule],
  template: `
    @for (seccion of secciones(); track $index; let i = $index) {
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
      </fieldset>
    }
  `,
  styles: `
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

  protected readonly escalas = ESCALAS;
  protected readonly resultado = resultado;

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

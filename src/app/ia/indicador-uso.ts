import { Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { LIMITE_DIARIO, UMBRAL_AVISO } from './uso-ia';
import { UsoIaService } from './uso-ia.service';

// "IA hoy: N de M", con aviso al acercarse al límite (R13). Con soloAviso, aparece recién desde el 80 %
@Component({
  selector: 'app-indicador-uso',
  template: `
    @if (llamadas() !== undefined && (!soloAviso() || estado())) {
      <span [class.aviso]="estado()" [class.banda]="soloAviso()">IA hoy: {{ llamadas() }} de {{ limite }}{{ estado() }}</span>
    }
  `,
  styles: `
    span {
      font-size: 0.875rem;
      color: var(--color-gray-text);
    }
    .aviso {
      color: var(--color-aviso);
      font-weight: 700;
    }
    .banda {
      display: block;
      padding: 0.5rem 1rem;
      text-align: center;
      background: var(--color-surface);
      border-bottom: 1px solid var(--color-border);
    }
  `,
})
export class IndicadorUso {
  readonly soloAviso = input(false, { transform: booleanAttribute });
  protected readonly limite = LIMITE_DIARIO;
  protected readonly llamadas = toSignal(inject(UsoIaService).llamadasHoy().pipe(catchError((error) => (console.error(error), of(undefined)))));
  protected readonly estado = computed(() => {
    const llamadas = this.llamadas() ?? 0;
    if (llamadas >= LIMITE_DIARIO) return ' (agotada)';
    return llamadas >= LIMITE_DIARIO * UMBRAL_AVISO ? ' (queda poco)' : '';
  });
}

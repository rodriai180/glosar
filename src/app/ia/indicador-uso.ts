import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LIMITE_DIARIO, UMBRAL_AVISO } from './uso-ia';
import { UsoIaService } from './uso-ia.service';

// "IA hoy: N de M", con aviso al acercarse al límite
@Component({
  selector: 'app-indicador-uso',
  template: `
    @if (llamadas() !== undefined) {
      <span [class.aviso]="estado()">IA hoy: {{ llamadas() }} de {{ limite }}{{ estado() }}</span>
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
  `,
})
export class IndicadorUso {
  protected readonly limite = LIMITE_DIARIO;
  protected readonly llamadas = toSignal(inject(UsoIaService).llamadasHoy());
  protected readonly estado = computed(() => {
    const llamadas = this.llamadas() ?? 0;
    if (llamadas >= LIMITE_DIARIO) return ' (agotada)';
    return llamadas >= LIMITE_DIARIO * UMBRAL_AVISO ? ' (queda poco)' : '';
  });
}

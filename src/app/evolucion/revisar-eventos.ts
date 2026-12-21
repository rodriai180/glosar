import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Eventos, EventosConfirmados, MedicacionPropuesta, ParaclinicaPropuesta, valorDeEstudio } from './eventos';

// Medicación y paraclínica propuestas por la IA: la médica corrige o descarta cada una antes de cerrar.
// Se guardan las que quedan, junto con el informe
@Component({
  selector: 'app-revisar-eventos',
  imports: [FormsModule],
  template: `
    @if (conMedicacion()) {
    <fieldset>
      <legend>Medicación</legend>
      @for (m of eventos().medicacion; track $index; let i = $index) {
        <div class="evento">
          <label>
            Tipo
            <select [name]="'tipo-' + i" [ngModel]="m.tipo" (ngModelChange)="cambiarMedicacion(i, { tipo: $event })">
              <option value="inicio">Inicio</option>
              <option value="cambio">Cambio</option>
              <option value="suspension">Suspensión</option>
            </select>
          </label>
          @if (m.tipo === 'cambio') {
            <label>Fármaco anterior <input [name]="'anterior-' + i" [ngModel]="m.farmacoAnterior" (ngModelChange)="cambiarMedicacion(i, { farmacoAnterior: $event })" /></label>
            <label>Dosis anterior <input [name]="'dosis-anterior-' + i" [ngModel]="m.dosisAnterior" (ngModelChange)="cambiarMedicacion(i, { dosisAnterior: $event })" /></label>
          }
          <label>Fármaco <input [name]="'farmaco-' + i" required [ngModel]="m.farmaco" (ngModelChange)="cambiarMedicacion(i, { farmaco: $event })" /></label>
          @if (m.tipo !== 'suspension') {
            <label>Dosis <input [name]="'dosis-' + i" [ngModel]="m.dosis" (ngModelChange)="cambiarMedicacion(i, { dosis: $event })" /></label>
          }
          <label>Desde <input [name]="'fecha-' + i" type="date" required [ngModel]="m.fecha" (ngModelChange)="cambiarMedicacion(i, { fecha: $event })" /></label>
          <label>Motivo <input [name]="'motivo-' + i" [ngModel]="m.motivo" (ngModelChange)="cambiarMedicacion(i, { motivo: $event })" /></label>
          <button class="boton-secundario" type="button" (click)="descartar('medicacion', i)">Descartar</button>
        </div>
      } @empty {
        <p class="secundario">Sin cambios de medicación.</p>
      }
    </fieldset>
    }
    <fieldset>
      <legend>Paraclínica</legend>
      @for (r of eventos().paraclinica; track $index; let i = $index) {
        <div class="evento">
          <label>Estudio <input [name]="'estudio-' + i" required [ngModel]="r.estudio" (ngModelChange)="cambiarParaclinica(i, { estudio: $event })" /></label>
          <label>Valor <input [name]="'valor-' + i" required [ngModel]="r.valor" (ngModelChange)="cambiarParaclinica(i, { valor: $event })" /></label>
          <label>Unidad <input [name]="'unidad-' + i" [ngModel]="r.unidad" (ngModelChange)="cambiarParaclinica(i, { unidad: $event })" /></label>
          <label>Fecha del estudio <input [name]="'fecha-estudio-' + i" type="date" required [ngModel]="r.fecha" (ngModelChange)="cambiarParaclinica(i, { fecha: $event })" /></label>
          <button class="boton-secundario" type="button" (click)="descartar('paraclinica', i)">Descartar</button>
        </div>
      } @empty {
        <p class="secundario">Sin resultados de estudios.</p>
      }
    </fieldset>
  `,
  styles: `
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 0.75rem;
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    legend {
      font-weight: 600;
    }
    .evento {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--color-border);
    }
    .evento:last-child {
      border-bottom: none;
    }
  `,
})
export class RevisarEventos {
  readonly eventos = model.required<Eventos>();
  // Un estudio adjunto trae solo paraclínica
  readonly conMedicacion = input(true);

  protected cambiarMedicacion(i: number, cambio: Partial<MedicacionPropuesta>) {
    this.eventos.update((e) => ({ ...e, medicacion: e.medicacion.map((m, k) => (k === i ? { ...m, ...cambio } : m)) }));
  }

  protected cambiarParaclinica(i: number, cambio: Partial<ParaclinicaPropuesta>) {
    this.eventos.update((e) => ({ ...e, paraclinica: e.paraclinica.map((r, k) => (k === i ? { ...r, ...cambio } : r)) }));
  }

  protected descartar(lista: keyof Eventos, i: number) {
    this.eventos.update((e) => ({ ...e, [lista]: e[lista].filter((_, k) => k !== i) }));
  }
}

// Lo que se guarda: sin espacios de más, vacíos como null, sin los datos anteriores si no es un cambio,
// y los valores numéricos como número
export function limpiarEventos({ medicacion, paraclinica }: Eventos): EventosConfirmados {
  const texto = (valor: string | null) => valor?.trim() || null;
  return {
    medicacion: medicacion.map((m) => {
      const cambio = m.tipo === 'cambio';
      return {
        ...m,
        farmaco: m.farmaco.trim(),
        dosis: m.tipo === 'suspension' ? null : texto(m.dosis),
        farmacoAnterior: cambio ? texto(m.farmacoAnterior) : null,
        dosisAnterior: cambio ? texto(m.dosisAnterior) : null,
        motivo: texto(m.motivo),
      };
    }),
    paraclinica: paraclinica.map((r) => ({ ...r, estudio: r.estudio.trim(), valor: valorDeEstudio(r.valor), unidad: texto(r.unidad) })),
  };
}

// Cada evento necesita su fármaco o estudio, su valor y su fecha
export const eventosCompletos = ({ medicacion, paraclinica }: Eventos) =>
  medicacion.every((m) => m.farmaco.trim() && m.fecha) && paraclinica.every((r) => r.estudio.trim() && r.valor.trim() && r.fecha);

import { DatePipe } from '@angular/common';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CitasService } from '../calendario/citas.service';
import { PlantillasService } from '../plantillas/plantillas.service';
import { ConId, Consulta, TIPOS_HISTORIA } from '../shared/modelo';
import { Volver } from '../shared/volver';
import { ConsultasService } from './consultas.service';
import { copiaDePlantilla, esDeHoy, opcionesDePlantilla, plantillaPropuesta } from './datos-consulta';

export const AVISO_SIN_VINCULO =
  'La consulta se abrió, pero no quedó unida a la cita de la agenda. Podés seguir: la cita sigue en la agenda.';

// "Nueva consulta" abre la consulta sin formulario, con valores por defecto: ahora, el tipo de historia de la última
// consulta (o el primero), la plantilla propuesta para ese tipo y tipo "Control". Se corrigen en "Cambiar datos".
// Desde la agenda llega con la cita (?cita=id&fecha=...): fecha de la cita y la consulta queda vinculada a ella.
// Desde el asistente puede llegar con el motivo (?motivo=...).
// Si ya hay una abierta de hoy, ofrece continuarla. La consulta se crea una sola vez: si falla el vínculo con la cita
// se entra igual y se avisa en la consulta (reintentar duplicaría la consulta)
@Component({
  selector: 'app-nueva-consulta',
  imports: [DatePipe, Volver],
  template: `
    <main class="pagina">
      <app-volver [a]="['/pacientes', pacienteId()]" texto="Volver al paciente" />
      @switch (estado()) {
        @case ('hay abierta') {
          @if (abiertaHoy(); as c) {
            <h1>Ya hay una consulta abierta de hoy</h1>
            <p class="secundario">{{ c.fecha.toDate() | date: 'HH:mm' }} · {{ c.tipo }}{{ c.motivo ? ' · ' + c.motivo : '' }}</p>
            <div class="acciones">
              <button class="boton" type="button" (click)="entrar(c.id)">Continuar esa consulta</button>
              <button class="boton-secundario" type="button" (click)="crear()">Abrir otra nueva</button>
            </div>
          }
        }
        @case ('error') {
          <h1>Nueva consulta</h1>
          <p class="error" role="alert">No se pudo abrir la consulta. Revisá la conexión y probá de nuevo.</p>
          <button class="boton" type="button" (click)="crear()">Reintentar</button>
        }
        @default {
          <h1>Nueva consulta</h1>
          <p class="secundario" role="status">Abriendo la consulta...</p>
        }
      }
    </main>
  `,
  styles: `
    .acciones {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
  `,
})
export class NuevaConsulta implements OnInit {
  private readonly consultas = inject(ConsultasService);
  private readonly plantillas = inject(PlantillasService);
  private readonly router = inject(Router);
  private readonly citas = inject(CitasService);

  readonly pacienteId = input.required<string>();
  readonly cita = input<string>();
  readonly fecha = input<string>();
  readonly motivo = input<string>();

  protected readonly estado = signal<'abriendo' | 'hay abierta' | 'error'>('abriendo');
  protected readonly abiertaHoy = signal<ConId<Consulta> | undefined>(undefined);
  private anteriores: ConId<Consulta>[] = [];
  private creando = false;

  async ngOnInit() {
    try {
      this.anteriores = await firstValueFrom(this.consultas.consultas(this.pacienteId()));
    } catch (error) {
      console.error(error);
      this.estado.set('error');
      return;
    }
    const abierta = this.anteriores.find((c) => c.estado === 'abierta' && esDeHoy(c.fecha.toDate()));
    if (abierta) {
      this.abiertaHoy.set(abierta);
      this.estado.set('hay abierta');
    } else await this.crear();
  }

  protected async crear() {
    if (this.creando) return;
    this.creando = true;
    this.estado.set('abriendo');
    let consultaId: string;
    try {
      const tipoHistoria = this.anteriores.find((c) => c.tipoHistoria)?.tipoHistoria ?? TIPOS_HISTORIA[0];
      const [todas, porTipo] = await Promise.all([firstValueFrom(this.plantillas.plantillas()), firstValueFrom(this.plantillas.porTipo())]);
      const plantilla = plantillaPropuesta(opcionesDePlantilla(todas, tipoHistoria), porTipo[tipoHistoria]);
      const fecha = this.fecha() ? new Date(this.fecha()!) : new Date();
      consultaId = await this.consultas.crear(this.pacienteId(), {
        fecha,
        tipo: 'Control',
        tipoHistoria,
        plantilla: copiaDePlantilla(plantilla),
        motivo: this.motivo()?.trim() ?? '',
      });
    } catch (error) {
      console.error(error);
      this.creando = false;
      this.estado.set('error');
      return;
    }
    await this.entrar(consultaId);
  }

  // replaceUrl: Volver desde la consulta va al paciente, no a esta pantalla (que abriría otra)
  protected async entrar(consultaId: string) {
    let aviso: string | undefined;
    if (this.cita()) {
      try {
        await this.citas.vincularConsulta(this.cita()!, this.pacienteId(), consultaId);
      } catch (error) {
        console.error(error);
        aviso = AVISO_SIN_VINCULO;
      }
    }
    await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', consultaId], { replaceUrl: true, state: aviso ? { aviso } : {} });
  }
}

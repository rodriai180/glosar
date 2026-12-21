import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { esFecha, eventosDesdeRespuesta, Eventos, SIN_EVENTOS } from '../evolucion/eventos';
import { eventosCompletos, limpiarEventos, RevisarEventos } from '../evolucion/revisar-eventos';
import { ErrorIa, IaService } from '../ia/ia.service';
import { AdjuntosService } from './adjuntos.service';
import { Imagenes } from './imagen';
import { Tapar } from './tapar';
import { MENSAJE_GRANDE, TAMANO_MAXIMO } from './trozos';

type Paso = 'elegir' | 'tapando' | 'pdf' | 'leyendo' | 'revisando' | 'guardando';

// Adjuntar un estudio a la consulta: foto (cámara o galería) o PDF. La foto se reduce y se tapa antes de cualquier
// otra cosa; el PDF solo sigue si la médica confirma que no tiene datos identificables. La IA transcribe la fecha
// y los valores, y la médica los confirma antes de guardar (pasan a Paraclínica)
@Component({
  selector: 'app-adjuntar',
  imports: [FormsModule, RevisarEventos, Tapar],
  template: `
    @switch (paso()) {
      @case ('elegir') {
        <div class="opciones">
          <label class="boton-secundario">Cámara<input type="file" accept="image/*" capture="environment" (change)="elegir($event)" hidden /></label>
          <label class="boton-secundario">Galería<input type="file" accept="image/*" (change)="elegir($event)" hidden /></label>
          <label class="boton-secundario">PDF<input type="file" accept="application/pdf" (change)="elegir($event)" hidden /></label>
        </div>
      }
      @case ('tapando') {
        <app-tapar [foto]="foto()!" (tapada)="leer($event, 'foto')" (cancelar)="reiniciar()" />
      }
      @case ('pdf') {
        <p>Un PDF no se puede tapar. Si tiene el nombre, la cédula u otro dato del paciente, sacale una captura de pantalla y subila como foto para taparlo.</p>
        <label><input type="checkbox" name="sinDatos" [(ngModel)]="sinDatos" /> Confirmo que este PDF no tiene datos que identifiquen al paciente</label>
        <div class="opciones">
          <button class="boton-secundario" type="button" (click)="reiniciar()">Cancelar</button>
          <button class="boton" type="button" [disabled]="!sinDatos()" (click)="leer(archivo()!, 'pdf')">Seguir</button>
        </div>
      }
      @case ('leyendo') {
        <p class="secundario" role="status">La IA está leyendo el estudio...</p>
      }
      @default {
        <form class="formulario" (ngSubmit)="guardar()">
          <label>Título<input name="titulo" required [(ngModel)]="titulo" placeholder="Hemograma" /></label>
          <label>Fecha del estudio<input name="fecha" type="date" [ngModel]="fechaEstudio()" (ngModelChange)="cambiarFecha($event)" /></label>
          <app-revisar-eventos [(eventos)]="eventos" [conMedicacion]="false" />
          <div class="opciones">
            <button class="boton-secundario" type="button" (click)="reiniciar()">Cancelar</button>
            <button class="boton" type="submit" [disabled]="paso() === 'guardando' || !titulo().trim() || !eventosCompletos(eventos())">Guardar estudio</button>
          </div>
        </form>
      }
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    .opciones {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0.5rem 0;
    }
  `,
})
export class Adjuntar {
  private readonly imagenes = inject(Imagenes);
  private readonly ia = inject(IaService);
  private readonly adjuntos = inject(AdjuntosService);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();

  protected readonly paso = signal<Paso>('elegir');
  protected readonly foto = signal<HTMLCanvasElement | null>(null);
  protected readonly archivo = signal<Blob | null>(null);
  private readonly tipo = signal<'foto' | 'pdf'>('foto');
  protected readonly sinDatos = signal(false);
  protected readonly titulo = signal('');
  protected readonly fechaEstudio = signal('');
  protected readonly eventos = signal<Eventos>(SIN_EVENTOS);
  protected readonly error = signal('');
  protected readonly eventosCompletos = eventosCompletos;

  protected async elegir(evento: Event) {
    const entrada = evento.target as HTMLInputElement;
    const elegido = entrada.files?.[0];
    entrada.value = '';
    if (!elegido) return;
    this.error.set('');
    if (elegido.type === 'application/pdf') {
      if (elegido.size > TAMANO_MAXIMO) return this.error.set(MENSAJE_GRANDE);
      this.archivo.set(elegido);
      this.paso.set('pdf');
      return;
    }
    try {
      this.foto.set(await this.imagenes.reducir(elegido));
      this.paso.set('tapando');
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo abrir la foto.');
    }
  }

  // Lo que recibe la IA y lo que se guarda es lo mismo: la foto tapada o el PDF confirmado
  protected async leer(archivo: Blob, tipo: 'foto' | 'pdf') {
    if (archivo.size > TAMANO_MAXIMO) return this.error.set(MENSAJE_GRANDE);
    this.archivo.set(archivo);
    this.tipo.set(tipo);
    this.paso.set('leyendo');
    try {
      const lectura = await this.ia.leerEstudio(archivo);
      // Sin una fecha válida, la médica la completa (los resultados no se guardan sin fecha)
      const fecha = lectura.fecha && esFecha(lectura.fecha) ? lectura.fecha : '';
      const { paraclinica } = eventosDesdeRespuesta({ paraclinica: lectura.resultados.map((r) => ({ ...r, fecha })) }, fecha);
      this.titulo.set(lectura.titulo);
      this.fechaEstudio.set(fecha);
      this.eventos.set({ medicacion: [], paraclinica });
    } catch (error) {
      console.error(error);
      this.error.set(`${error instanceof ErrorIa ? error.message : 'La IA no pudo leer el estudio.'} Podés guardarlo igual, con título y fecha.`);
    }
    this.paso.set('revisando');
  }

  // Los resultados de un estudio tienen la fecha del estudio
  protected cambiarFecha(fecha: string) {
    this.fechaEstudio.set(fecha);
    this.eventos.update((e) => ({ ...e, paraclinica: e.paraclinica.map((r) => ({ ...r, fecha })) }));
  }

  protected async guardar() {
    this.paso.set('guardando');
    this.error.set('');
    try {
      const datos = { archivo: this.archivo()!, tipo: this.tipo(), titulo: this.titulo().trim(), fechaEstudio: this.fechaEstudio() || null };
      await this.adjuntos.guardar(this.pacienteId(), this.consultaId(), datos, limpiarEventos(this.eventos()).paraclinica);
      this.reiniciar();
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo guardar el estudio. Probá de nuevo.');
      this.paso.set('revisando');
    }
  }

  protected reiniciar() {
    this.paso.set('elegir');
    this.error.set('');
    this.foto.set(null);
    this.archivo.set(null);
    this.sinDatos.set(false);
    this.titulo.set('');
    this.fechaEstudio.set('');
    this.eventos.set(SIN_EVENTOS);
  }
}

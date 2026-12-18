import { formatDate } from '@angular/common';
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { HistoriaService } from '../pacientes/historia.service';
import { RegistroService } from '../registro/registro.service';
import { bloquesDelPaciente } from './exportar';
import { generarPdf } from './pdf';

// En dos pasos: primero se arma el PDF (lee todo el paciente) y después se descarga o se comparte.
// Compartir tiene que salir directo de un toque de la médica, por eso no va en el mismo paso que la lectura.
// Con consultaId, el PDF lleva solo esa consulta
@Component({
  selector: 'app-exportar-pdf',
  template: `
    @if (archivo(); as archivo) {
      <div class="acciones">
        <a class="boton" [href]="url()" [download]="archivo.name">Descargar PDF</a>
        @if (puedeCompartir()) {
          <button class="boton-secundario" type="button" (click)="compartir(archivo)">Compartir PDF</button>
        }
      </div>
    } @else {
      <button class="boton-secundario" type="button" [disabled]="generando()" (click)="generar()">
        {{ generando() ? 'Generando PDF...' : consultaId() ? 'PDF de esta consulta' : 'Exportar PDF' }}
      </button>
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    .acciones {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
  `,
})
export class ExportarPdf {
  readonly pacienteId = input.required<string>();
  readonly consultaId = input<string>();

  private readonly historia = inject(HistoriaService);
  private readonly registro = inject(RegistroService);
  protected readonly archivo = signal<File | null>(null);
  protected readonly url = signal('');
  protected readonly puedeCompartir = signal(false);
  protected readonly generando = signal(false);
  protected readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => URL.revokeObjectURL(this.url()));
  }

  protected async generar() {
    this.generando.set(true);
    this.error.set('');
    try {
      const { paciente, consultas, chatGeneral } = await this.historia.datos(this.pacienteId());
      const consulta = consultas.find((c) => c.consulta.id === this.consultaId());
      const nombre = paciente.nombre.replace(/[\\/:*?"<>|]/g, '');
      const pdf = generarPdf(bloquesDelPaciente(paciente, consulta ? [consulta] : consultas, consulta ? [] : chatGeneral, new Date()));
      const titulo = consulta ? `Consulta del ${formatDate(consulta.consulta.fecha.toDate(), 'dd-MM-yyyy', 'en-US')} de ${nombre}` : `Historia de ${nombre}`;
      const archivo = new File([pdf], `${titulo}.pdf`, { type: 'application/pdf' });
      this.url.set(URL.createObjectURL(archivo));
      this.puedeCompartir.set(!!navigator.canShare?.({ files: [archivo] }));
      await this.registro.registrar('exportar', consulta ? 'consulta' : 'paciente', consulta?.consulta.id ?? this.pacienteId(), this.pacienteId());
      this.archivo.set(archivo);
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo generar el PDF. Probá de nuevo.');
    } finally {
      this.generando.set(false);
    }
  }

  protected async compartir(archivo: File) {
    try {
      await navigator.share({ files: [archivo], title: archivo.name });
    } catch (e) {
      // Cerrar el menú de compartir sin elegir nada no es un error
      if ((e as Error).name !== 'AbortError') this.error.set('No se pudo compartir el PDF. Probá con Descargar PDF.');
    }
  }
}

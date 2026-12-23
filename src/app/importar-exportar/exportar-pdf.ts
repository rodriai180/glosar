import { formatDate } from '@angular/common';
import { booleanAttribute, Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { HistoriaService } from '../pacientes/historia.service';
import { RegistroService } from '../registro/registro.service';
import { bloquesDelPaciente } from './exportar';
import { generarPdf } from './pdf';

// En dos pasos: primero se arma el PDF (lee todo el paciente) y después se descarga o se comparte.
// Compartir tiene que salir directo de un toque de la médica, por eso no va en el mismo paso que la lectura.
// Con consultaId, el PDF lleva solo esa consulta. Con preparar (al cerrar una consulta) se arma solo, sin un toque.
// El registro de accesos anota la exportación al descargar o compartir, que es cuando el PDF sale de la app
@Component({
  selector: 'app-exportar-pdf',
  template: `
    @if (archivo(); as archivo) {
      <div class="acciones">
        @if (puedeCompartir()) {
          <button class="boton" type="button" (click)="compartir(archivo)">Compartir PDF</button>
        }
        <a [class]="puedeCompartir() ? 'boton-secundario' : 'boton'" [href]="url()" [download]="archivo.name" (click)="registrar()">Descargar PDF</a>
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
    :host {
      display: block;
    }
    .acciones {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;

      > * {
        flex: 1 1 10rem;
      }
    }
  `,
})
export class ExportarPdf implements OnInit {
  readonly pacienteId = input.required<string>();
  readonly consultaId = input<string>();
  readonly preparar = input(false, { transform: booleanAttribute });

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

  ngOnInit() {
    if (this.preparar()) void this.generar();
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
      this.archivo.set(archivo);
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo generar el PDF. Probá de nuevo.');
    } finally {
      this.generando.set(false);
    }
  }

  protected registrar() {
    const consultaId = this.consultaId();
    this.registro.registrar('exportar', consultaId ? 'consulta' : 'paciente', consultaId ?? this.pacienteId(), this.pacienteId()).catch((error) => console.error(error));
  }

  protected async compartir(archivo: File) {
    this.registrar();
    try {
      await navigator.share({ files: [archivo], title: archivo.name });
    } catch (e) {
      // Cerrar el menú de compartir sin elegir nada no es un error
      if ((e as Error).name !== 'AbortError') this.error.set('No se pudo compartir el PDF. Probá con Descargar PDF.');
    }
  }
}

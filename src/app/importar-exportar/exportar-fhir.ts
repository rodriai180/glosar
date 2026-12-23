import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { conAnulados } from '../evolucion/evolucion';
import { EvolucionService } from '../evolucion/evolucion.service';
import { HistoriaService } from '../pacientes/historia.service';
import { RegistroService } from '../registro/registro.service';
import { bundleFhir } from './fhir';

// Todo el paciente en un archivo JSON HL7 FHIR R4 (parte 30), para pasarlo a otro sistema de historia clínica
@Component({
  selector: 'app-exportar-fhir',
  template: `
    @if (archivo(); as archivo) {
      <a class="boton" [href]="url()" [download]="archivo.name">Descargar archivo</a>
    } @else {
      <button class="boton-secundario" type="button" [disabled]="generando()" (click)="generar()">
        {{ generando() ? 'Generando el archivo...' : 'Archivo para otro sistema médico' }}
      </button>
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
})
export class ExportarFhir {
  readonly pacienteId = input.required<string>();

  private readonly historia = inject(HistoriaService);
  private readonly evolucion = inject(EvolucionService);
  private readonly registro = inject(RegistroService);
  protected readonly archivo = signal<File | null>(null);
  protected readonly url = signal('');
  protected readonly generando = signal(false);
  protected readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => URL.revokeObjectURL(this.url()));
  }

  protected async generar() {
    const pacienteId = this.pacienteId();
    this.generando.set(true);
    this.error.set('');
    try {
      const { paciente, consultas } = await this.historia.datos(pacienteId);
      const medicacion = conAnulados(await firstValueFrom(this.evolucion.medicacion(pacienteId)));
      const paraclinica = conAnulados(await firstValueFrom(this.evolucion.paraclinica(pacienteId)));
      const bundle = bundleFhir({ paciente, consultas: consultas.map((c) => c.consulta), medicacion, paraclinica }, new Date());
      const archivo = new File([JSON.stringify(bundle, null, 2)], `Historia de ${paciente.nombre.replace(/[\\/:*?"<>|]/g, '')}.fhir.json`, {
        type: 'application/fhir+json',
      });
      this.url.set(URL.createObjectURL(archivo));
      await this.registro.registrar('exportar', 'paciente', pacienteId, pacienteId);
      this.archivo.set(archivo);
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo generar el archivo. Probá de nuevo.');
    } finally {
      this.generando.set(false);
    }
  }
}

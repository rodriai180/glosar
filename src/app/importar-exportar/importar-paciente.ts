import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { conOcupado } from '../shared/accion';
import { HistorialImportado } from './historial-importado';
import { ImportarService } from './importar.service';
import { ArchivoImportado, separarConsultas } from './markdown';

// Importa un paciente desde un archivo markdown (por ejemplo, exportado de ChatGPT), con una consulta cerrada por fecha
@Component({
  selector: 'app-importar-paciente',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, HistorialImportado],
  template: `
    <main class="pagina">
      <h1>Importar paciente</h1>
      @if (importado(); as i) {
        <app-historial-importado [pacienteId]="i.pacienteId" [consultaIds]="i.consultaIds" [consultas]="i.consultas" />
      } @else {
        <p class="secundario">
          Pasá a Glosar la historia que tenés en otro lado, por ejemplo en ChatGPT. En el archivo, cada consulta tiene que empezar con su
          fecha (12/03/2025 o 12 de marzo de 2025).
        </p>
        <label [class]="archivo() ? 'boton-secundario elegir' : 'boton elegir'">
          {{ archivo() ? 'Elegir otro archivo' : 'Elegir archivo de texto' }}
          <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" (change)="leer($event)" />
        </label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (archivo(); as archivo) {
          <h2>{{ archivo.consultas.length }} {{ archivo.consultas.length === 1 ? 'consulta encontrada' : 'consultas encontradas' }}</h2>
          <ul class="lista">
            @for (consulta of archivo.consultas; track consulta.fecha) {
              <li>
                <strong>{{ consulta.fecha | date: 'dd/MM/yyyy' }}</strong>
                <span class="secundario">{{ consulta.motivo }}</span>
              </li>
            }
          </ul>
          @if (archivo.antecedentes) {
            <p class="secundario">El texto anterior a la primera fecha se guarda en el chat general del paciente.</p>
          }
          <form class="formulario" [formGroup]="formulario" (ngSubmit)="importar(archivo)">
            <label>Nombre y apellido <input formControlName="nombre" autocomplete="off" /></label>
            <label>Documento <input formControlName="documento" autocomplete="off" /></label>
            <button class="boton" type="submit" [disabled]="formulario.invalid || importando()">Importar paciente</button>
          </form>
        }
        <a class="boton-secundario cancelar" routerLink="/">Cancelar</a>
      }
    </main>
  `,
  styles: `
    .lista li {
      display: flex;
      flex-direction: column;
    }
    .elegir {
      position: relative;
      width: 100%;
    }
    .elegir:focus-within {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }
    /* Todo el botón abre el selector; el control del navegador no se ve, pero recibe el toque y el foco */
    .elegir input {
      position: absolute;
      inset: 0;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }
    .cancelar {
      margin-top: 1rem;
    }
  `,
})
export class ImportarPaciente {
  private readonly importador = inject(ImportarService);

  protected readonly archivo = signal<ArchivoImportado | null>(null);
  protected readonly error = signal('');
  protected readonly importando = signal(false);
  protected readonly importado = signal<{ pacienteId: string; consultaIds: string[]; consultas: ArchivoImportado['consultas'] } | null>(null);
  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    nombre: ['', Validators.required],
    documento: ['', Validators.required],
  });

  protected async leer(evento: Event) {
    const archivo = separarConsultas(await (evento.target as HTMLInputElement).files![0].text());
    const encontrado = archivo.consultas.length > 0;
    this.archivo.set(encontrado ? archivo : null);
    this.error.set(
      encontrado ? '' : 'No se encontraron fechas de consulta en el archivo. Cada consulta tiene que empezar con su fecha, por ejemplo "12/03/2025".',
    );
    this.formulario.setValue({ nombre: archivo.nombre, documento: archivo.documento });
  }

  protected importar(archivo: ArchivoImportado) {
    const { nombre, documento } = this.formulario.getRawValue();
    return conOcupado(
      this.importando,
      this.error,
      async () => {
        const { pacienteId, consultaIds } = await this.importador.importar(archivo, nombre.trim(), documento.trim());
        this.importado.set({ pacienteId, consultaIds, consultas: archivo.consultas });
      },
      'No se pudo importar el paciente. Probá de nuevo.',
    );
  }
}

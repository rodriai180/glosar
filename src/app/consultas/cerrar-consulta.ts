import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Eventos, eventosDesdeRespuesta, SIN_EVENTOS } from '../evolucion/eventos';
import { eventosCompletos, limpiarEventos, RevisarEventos } from '../evolucion/revisar-eventos';
import { ErrorIa, IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLA_SIN_TIPO } from '../plantillas/tipos';
import { Barra } from '../shared/barra';
import { diaIso } from '../shared/fechas';
import { InformeSeccion } from '../shared/modelo';
import { Volver } from '../shared/volver';
import { ConsultasService } from './consultas.service';
import { pedidoDeInforme } from './informe';
import { limpiar, RevisarInforme } from './revisar-informe';
import { conDatos, esquemaDeInforme, informeDesdeRespuesta, informeVacio } from './secciones';

// Cierre de una consulta: la IA completa la plantilla elegida al abrirla y propone la medicación y la paraclínica;
// la médica revisa sección por sección, corrige o descarta cada evento y confirma. Nada se guarda hasta que confirma.
@Component({
  selector: 'app-cerrar-consulta',
  imports: [RevisarEventos, RevisarInforme, Volver],
  template: `
    <main class="pagina">
      <app-volver [a]="volver()" texto="Volver a la consulta" />
      <h1>Cerrar consulta</h1>
      @if (consulta.value()?.estado === 'cerrada') {
        <p class="secundario" role="status">Esta consulta ya está cerrada.</p>
      } @else {
        <div class="formulario">
          <p class="secundario">Plantilla: {{ plantilla().nombre }}</p>
          <button class="boton-secundario" type="button" [disabled]="!listo() || estado() === 'generando'" (click)="generar()">
            {{ estado() === 'generando' ? 'Generando informe...' : secciones() ? 'Generar de nuevo' : 'Generar informe' }}
          </button>
          @if (error() && !secciones()) {
            <button class="boton-secundario" type="button" (click)="aMano()">Completar sin la IA</button>
          }
          @if (secciones(); as lista) {
            <p>Revisá cada sección y corregí lo que haga falta.</p>
            <app-revisar-informe [secciones]="lista" (seccionesChange)="secciones.set($event)" />
            <h2>Medicación y paraclínica</h2>
            <p class="secundario">Se guardan con el informe. Corregí o descartá lo que no corresponda.</p>
            <app-revisar-eventos [(eventos)]="eventos" />
            @if (vacias().length) {
              <p class="aviso" role="status">Quedaron secciones sin datos: {{ vacias().join(', ') }}. Podés cerrar igual.</p>
            }
            <button class="boton" type="button" [disabled]="estado() === 'guardando' || !conDatos(lista) || !eventosCompletos(eventos())" (click)="confirmar(lista)">
              Confirmar y cerrar
            </button>
          }
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
        </div>
      }
    </main>
  `,
  styles: `
    .aviso {
      color: var(--color-aviso);
    }
  `,
})
export class CerrarConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly pacientes = inject(PacientesService);
  private readonly ia = inject(IaService);
  private readonly router = inject(Router);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();
  // ?generar=1 cuando la médica pidió el cierre por voz: el informe se genera sin tocar nada
  readonly generarAlEntrar = input<string>(undefined, { alias: 'generar' });

  private readonly ids = computed(() => ({ pacienteId: this.pacienteId(), consultaId: this.consultaId() }));
  protected readonly consulta = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.consulta(params.pacienteId, params.consultaId) });
  private readonly mensajes = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.mensajes(params.pacienteId, params.consultaId) });
  private readonly seudonimos = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.seudonimos(params) });

  // Las consultas de la v1 no tienen plantilla copiada
  protected readonly plantilla = computed(() => this.consulta.value()?.plantilla ?? PLANTILLA_SIN_TIPO);
  protected readonly secciones = signal<InformeSeccion[] | null>(null);
  protected readonly eventos = signal<Eventos>(SIN_EVENTOS);
  // Aviso antes de cerrar (parte 26): no impide cerrar
  protected readonly vacias = computed(() => (this.secciones() ?? []).filter((s) => !conDatos([s])).map((s) => s.titulo));
  protected readonly estado = signal<'eligiendo' | 'generando' | 'revisando' | 'guardando'>('eligiendo');
  protected readonly error = signal('');
  protected readonly volver = computed(() => ['/pacientes', this.pacienteId(), 'consultas', this.consultaId()]);
  protected readonly conDatos = conDatos;
  protected readonly eventosCompletos = eventosCompletos;
  protected readonly listo = computed(() => !!this.consulta.value() && !!this.mensajes.value() && !!this.seudonimos.value());

  private generadoAlEntrar = false;

  constructor() {
    // Al cerrar manda la revisión del informe: sin barra de navegación
    inject(Barra).ocultarMientras(() => true);
    effect(() => {
      if (this.generarAlEntrar() && this.listo() && !this.generadoAlEntrar && this.consulta.value()?.estado === 'abierta') {
        this.generadoAlEntrar = true;
        untracked(() => this.generar());
      }
    });
  }

  protected async generar() {
    this.estado.set('generando');
    this.error.set('');
    const { secciones } = this.plantilla();
    try {
      const pedido = pedidoDeInforme(this.consulta.value()!, this.mensajes.value()!, secciones);
      const respuesta = await this.ia.extraer<Record<string, unknown>>(pedido, esquemaDeInforme(secciones), this.seudonimos.value()!);
      this.secciones.set(informeDesdeRespuesta(secciones, respuesta));
      this.eventos.set(eventosDesdeRespuesta(respuesta, diaIso(this.consulta.value()!.fecha.toDate())));
      this.estado.set('revisando');
    } catch (error) {
      console.error(error);
      this.error.set(error instanceof ErrorIa ? error.message : 'No se pudo generar el informe.');
      this.estado.set(this.secciones() ? 'revisando' : 'eligiendo');
    }
  }

  protected aMano() {
    this.error.set('');
    this.secciones.set(informeVacio(this.plantilla().secciones));
    this.estado.set('revisando');
  }

  protected async confirmar(secciones: InformeSeccion[]) {
    this.estado.set('guardando');
    this.error.set('');
    const { id, nombre } = this.plantilla();
    try {
      const informe = { secciones: limpiar(secciones), plantillaId: id, plantillaNombre: nombre };
      await this.consultas.cerrar(this.pacienteId(), this.consultaId(), informe, limpiarEventos(this.eventos()));
      await this.router.navigate(this.volver());
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo guardar el informe. Probá de nuevo.');
      this.estado.set('revisando');
    }
  }
}

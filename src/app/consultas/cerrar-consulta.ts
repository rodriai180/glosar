import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Eventos, eventosDesdeRespuesta, SIN_EVENTOS } from '../evolucion/eventos';
import { eventosCompletos, limpiarEventos, RevisarEventos } from '../evolucion/revisar-eventos';
import { ErrorIa, IaService } from '../ia/ia.service';
import { ExportarPdf } from '../importar-exportar/exportar-pdf';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLA_SIN_TIPO } from '../plantillas/tipos';
import { Barra } from '../shared/barra';
import { diaIso } from '../shared/fechas';
import { NoCargo } from '../shared/no-cargo';
import { InformeSeccion } from '../shared/modelo';
import { Volver } from '../shared/volver';
import { BorradoresInforme, BorradorInforme, OrigenBorrador } from './borradores-informe';
import { ConsultasService } from './consultas.service';
import { pedidoDeInforme } from './informe';
import { limpiar, RevisarInforme } from './revisar-informe';
import { conDatos, esquemaDeInforme, informeDesdeRespuesta, informeVacio, instruccionesDeInforme } from './secciones';
import { VistaInforme } from './vista-informe';

export const SIN_NOTAS = 'Esta consulta todavía no tiene notas. Grabá o escribí lo que pasó y después cerrala.';

export const CONSULTA_CAMBIO = 'La consulta cambió después de armar este borrador: hay notas nuevas o datos corregidos. Revisalo antes de cerrar.';
export const PLANTILLA_CAMBIO = 'Cambiaste la plantilla después de armar este borrador. Para cerrar, armalo de nuevo con la plantilla nueva.';

// Cierre de una consulta: al entrar, la IA completa la plantilla elegida al abrirla y propone la medicación y la paraclínica
// (sin notas no se la llama). El borrador queda en memoria (BorradoresInforme): volver y entrar otra vez lo recupera sin
// llamar de nuevo a la IA; solo "Generar de nuevo" lo reemplaza. La médica lee el borrador, toca una sección para corregirla, corrige o
// descarta cada evento y confirma. Nada se guarda hasta que confirma. Cerrada, muestra el informe y el PDF para compartir
@Component({
  selector: 'app-cerrar-consulta',
  imports: [ExportarPdf, NoCargo, RevisarEventos, RevisarInforme, RouterLink, Volver, VistaInforme],
  template: `
    <main class="pagina">
      <app-volver [a]="volver()" texto="Volver a la consulta" />
      @if (falla()) {
        <h1>Cerrar consulta</h1>
        <app-no-cargo texto="No se pudo cargar la consulta." [cargando]="recargando()" (reintentar)="recargar()" />
      } @else if (consulta.value(); as c) {
        @if (c.estado === 'cerrada') {
          <h1>Consulta cerrada</h1>
          @if (c.informe; as informe) {
            <section class="tarjeta">
              <app-vista-informe [informe]="informe" />
            </section>
          }
          <div class="acciones">
            <app-exportar-pdf [pacienteId]="pacienteId()" [consultaId]="consultaId()" preparar />
            <a class="boton-secundario" [routerLink]="['/pacientes', pacienteId()]">Volver al paciente</a>
          </div>
        } @else {
          <h1>Cerrar consulta</h1>
          @if (sinNotas() && !secciones()) {
            <p role="status">{{ sinNotasTexto }}</p>
            <div class="acciones">
              <a class="boton" [routerLink]="volver()">Volver a la consulta</a>
              <button class="boton-secundario" type="button" (click)="aMano()">Completar sin la IA</button>
            </div>
          } @else {
            <div class="formulario">
              <p class="secundario">Plantilla: {{ plantilla().nombre }}</p>
              @if (estado() === 'generando') {
                <p class="trabajando" role="status"><span class="punto" aria-hidden="true"></span>Armando el informe con tus notas...</p>
              } @else if (!listo()) {
                <p class="secundario" role="status">Cargando la consulta...</p>
              }
              @if (error() && !secciones()) {
                <p class="error" role="alert">{{ error() }}</p>
                <button class="boton" type="button" (click)="generar()">Reintentar</button>
                <button class="boton-secundario" type="button" (click)="aMano()">Completar sin la IA</button>
              }
              @if (secciones(); as lista) {
                <p class="borrador">Borrador: no se guarda hasta que confirmes.</p>
                @if (desactualizado(); as motivo) {
                  <div class="cambio" role="status">
                    <p>{{ motivo }}</p>
                    @if (!sinNotas()) {
                      <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="generar()">Generar de nuevo</button>
                    }
                    @if (!plantillaCambiada()) {
                      <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="revisado()">Ya lo revisé</button>
                    } @else {
                      <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="aMano()">Completar sin la IA</button>
                    }
                    @if (!sinNotas() || plantillaCambiada()) {
                      <p class="secundario">{{ plantillaCambiada() ? 'Se' : 'Generar de nuevo' }} reemplaza lo que hayas corregido, también la medicación y los estudios.</p>
                    }
                  </div>
                }
                <app-revisar-informe [secciones]="lista" [armado]="armado()" (seccionesChange)="secciones.set($event)" />
                <h2>Medicación y paraclínica</h2>
                <p class="secundario">Se guardan con el informe. Corregí o descartá lo que no corresponda.</p>
                <app-revisar-eventos [(eventos)]="eventos" />
                @if (vacias().length) {
                  <p class="aviso" role="status">Quedaron secciones sin datos: {{ vacias().join(', ') }}. Podés cerrar igual.</p>
                }
                @if (!sinNotas() && !desactualizado()) {
                  <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="generar()">Generar de nuevo</button>
                  <p class="secundario">Generar de nuevo reemplaza lo que hayas corregido.</p>
                }
                @if (error()) {
                  <p class="error" role="alert">{{ error() }}</p>
                }
                <div class="confirmar">
                  @if (falta(); as motivo) {
                    <p class="secundario">{{ motivo }}</p>
                  } @else if (desactualizado()) {
                    <p class="aviso">La consulta cambió después de este borrador: revisá el aviso de arriba.</p>
                  }
                  <button class="boton" type="button" [disabled]="!!falta() || estado() === 'guardando'" (click)="confirmar(lista)">
                    {{ estado() === 'guardando' ? 'Guardando...' : 'Confirmar y cerrar' }}
                  </button>
                </div>
              }
            </div>
          }
        }
      } @else {
        <p class="secundario" role="status">Cargando la consulta...</p>
      }
    </main>
  `,
  styles: `
    .aviso {
      color: var(--color-aviso);
    }
    .borrador {
      margin: 0;
      padding: 0.5rem 0.75rem;
      color: var(--color-aviso);
      border-left: 3px solid var(--color-aviso);
    }
    .cambio {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem 1rem;
      background: var(--color-surface);
      border: 2px solid var(--color-aviso);
      border-radius: 0.75rem;

      p {
        margin: 0;
      }
    }
    .tarjeta {
      padding: 0.75rem 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    .acciones {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .trabajando {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-weight: 600;
    }
    .punto {
      width: 0.75rem;
      height: 0.75rem;
      border-radius: 50%;
      background: var(--color-accent);
      animation: latir 1s ease-in-out infinite;
    }
    @keyframes latir {
      50% {
        opacity: 0.3;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .punto {
        animation: none;
      }
    }
    /* Confirmar queda fijo abajo, al alcance del pulgar (en esta pantalla no hay barra de navegación) */
    .confirmar {
      position: sticky;
      bottom: 0;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0 -1rem -1rem;
      padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom, 0px));
      background: var(--color-background);
      border-top: 1px solid var(--color-border);

      p {
        margin: 0;
      }
      .boton {
        width: 100%;
      }
    }
  `,
})
export class CerrarConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly pacientes = inject(PacientesService);
  private readonly ia = inject(IaService);
  private readonly borradores = inject(BorradoresInforme);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();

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
  protected readonly listo = computed(() => !!this.consulta.value() && !!this.mensajes.value() && !!this.seudonimos.value());
  protected readonly sinNotas = computed(() => this.mensajes.value()?.length === 0);
  // Sin la consulta, las notas o los datos del paciente no se puede armar ni confirmar el informe
  protected readonly falla = computed(() => [this.consulta, this.mensajes, this.seudonimos].some((dato) => dato.error()));
  protected readonly recargando = computed(() => [this.consulta, this.mensajes, this.seudonimos].some((dato) => dato.error() && dato.isLoading()));
  protected readonly ocupado = computed(() => this.estado() === 'generando' || this.estado() === 'guardando');
  // Por qué "Confirmar y cerrar" está apagado; vacío si se puede confirmar
  protected readonly falta = computed(() => {
    const secciones = this.secciones();
    if (this.estado() === 'generando') return 'Esperá a que termine el informe.';
    if (this.plantillaCambiada()) return 'Para cerrar, armá el informe de nuevo con la plantilla nueva.';
    if (!secciones || !conDatos(secciones)) return 'Para cerrar, el informe necesita al menos una sección con datos.';
    if (!eventosCompletos(this.eventos())) return 'Completá o descartá la medicación y los estudios a los que les falta el nombre, el valor o la fecha.';
    return '';
  });
  protected readonly sinNotasTexto = SIN_NOTAS;
  // El cierre no tiene vuelta atrás: lo que cambió después de armar el borrador no puede pasar sin aviso, y las secciones
  // de una plantilla no se guardan con el nombre de otra
  private readonly origen = signal<OrigenBorrador | null>(null);
  protected readonly plantillaCambiada = computed(() => !!this.origen() && this.origen()!.plantilla !== this.origenActual().plantilla);
  protected readonly desactualizado = computed(() => {
    if (this.plantillaCambiada()) return PLANTILLA_CAMBIO;
    return this.origen() && this.origen()!.datos !== this.origenActual().datos ? CONSULTA_CAMBIO : '';
  });

  // Cuántas veces se armó el informe en esta pantalla
  protected readonly armado = signal(0);

  private entrada = false;

  constructor() {
    // Al cerrar manda la revisión del informe: sin barra de navegación
    inject(Barra).ocultarMientras(() => true);
    // Al entrar: el borrador que quedó de antes o, si no hay y hay notas, el informe pedido a la IA
    effect(() => {
      if (this.falla() || !this.listo() || this.entrada || this.consulta.value()?.estado !== 'abierta') return;
      const borrador = this.borradores.leer(this.consultaId());
      // Sin notas todavía: si llega una (por ejemplo, desde otro dispositivo), se genera
      if (!borrador && this.sinNotas()) return;
      this.entrada = true;
      untracked(() => {
        if (borrador) this.mostrar(borrador);
        else void this.generar();
      });
    });
    // Pidió "Generar de nuevo", salió y volvió antes de la respuesta: al llegar, reemplaza al que está a la vista
    effect(() => {
      const borrador = this.borradores.leer(this.consultaId());
      untracked(() => {
        if (borrador && this.estado() === 'revisando' && borrador.origen !== this.origen()) this.mostrar(borrador);
      });
    });
    // Cada corrección queda en el borrador
    effect(() => {
      const secciones = this.secciones();
      const eventos = this.eventos();
      const origen = this.origen();
      untracked(() => {
        const guardado = this.borradores.leer(this.consultaId());
        if (guardado?.secciones === secciones && guardado.eventos === eventos && guardado.origen === origen) return;
        if (secciones && origen) this.borradores.guardar(this.consultaId(), { secciones, eventos, origen });
      });
    });
  }

  private mostrar({ secciones, eventos, origen }: BorradorInforme) {
    this.secciones.set(secciones);
    this.eventos.set(eventos);
    this.origen.set(origen);
    this.armado.update((n) => n + 1);
    this.estado.set('revisando');
  }

  private origenActual(): OrigenBorrador {
    const { id, secciones } = this.plantilla();
    const { fecha, tipo, motivo } = this.consulta.value()!;
    const notas = this.mensajes.value()!.filter((m) => !m.posterior).map((m) => m.texto);
    return { plantilla: `${id}\n${instruccionesDeInforme(secciones)}`, datos: JSON.stringify([fecha.toMillis(), tipo, motivo, notas]) };
  }

  protected recargar() {
    for (const dato of [this.consulta, this.mensajes, this.seudonimos]) if (dato.error()) dato.reload();
  }

  protected async generar() {
    this.estado.set('generando');
    this.error.set('');
    const { secciones } = this.plantilla();
    const consulta = this.consulta.value()!;
    const consultaId = this.consultaId();
    const origen = this.origenActual();
    const anterior = this.borradores.leer(consultaId);
    try {
      const pedido = pedidoDeInforme(consulta, this.mensajes.value()!, secciones);
      const respuesta = await this.ia.extraer<Record<string, unknown>>(pedido, esquemaDeInforme(secciones), this.seudonimos.value()!);
      const informe = informeDesdeRespuesta(secciones, respuesta);
      const eventos = eventosDesdeRespuesta(respuesta, diaIso(consulta.fecha.toDate()));
      // Si la médica ya salió de la pantalla, el informe la espera para cuando vuelva (salvo que haya corregido otro)
      if (this.borradores.leer(consultaId) === anterior) this.borradores.guardar(consultaId, { secciones: informe, eventos, origen });
      this.secciones.set(informe);
      this.armado.update((n) => n + 1);
      this.eventos.set(eventos);
      this.origen.set(origen);
      this.estado.set('revisando');
    } catch (error) {
      console.error(error);
      this.error.set(error instanceof ErrorIa ? error.message : 'No se pudo generar el informe.');
      this.estado.set(this.secciones() ? 'revisando' : 'eligiendo');
    }
  }

  // La médica leyó lo que cambió y el borrador sirve igual
  protected revisado() {
    this.origen.set(this.origenActual());
  }

  protected aMano() {
    this.error.set('');
    this.entrada = true;
    this.secciones.set(informeVacio(this.plantilla().secciones));
    this.armado.update((n) => n + 1);
    this.eventos.set(SIN_EVENTOS);
    this.origen.set(this.origenActual());
    this.estado.set('revisando');
  }

  // Al confirmar, la consulta pasa a cerrada (lo trae el listener) y la pantalla muestra el informe con el PDF
  protected async confirmar(secciones: InformeSeccion[]) {
    this.estado.set('guardando');
    this.error.set('');
    const { id, nombre } = this.plantilla();
    try {
      const informe = { secciones: limpiar(secciones), plantillaId: id, plantillaNombre: nombre };
      await this.consultas.cerrar(this.pacienteId(), this.consultaId(), informe, limpiarEventos(this.eventos()));
      this.borradores.olvidar(this.consultaId());
    } catch (error) {
      console.error(error);
      this.error.set('No se pudo guardar el informe. Probá de nuevo.');
      this.estado.set('revisando');
    }
  }
}

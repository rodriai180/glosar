import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Adjuntar } from '../adjuntos/adjuntar';
import { Sugerencias } from '../guias/sugerencias';
import { Faltantes as FaltantesDictados, NotaTranscripta } from '../ia/ia.service';
import { PLANTILLA_SIN_TIPO } from '../plantillas/tipos';
import { RegistroService } from '../registro/registro.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { Barra } from '../shared/barra';
import { Conexion } from '../shared/conexion';
import { Chat } from '../shared/chat';
import { MensajeConsulta } from '../shared/modelo';
import { NoCargo } from '../shared/no-cargo';
import { Volver } from '../shared/volver';
import { EnVivo } from '../voz/en-vivo';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { CambiarDatos } from './cambiar-datos';
import { ConsultasService } from './consultas.service';
import { Faltantes } from './faltantes';
import { Pendientes } from './pendientes';
import { PendientesService } from './pendientes.service';
import { VistaInforme } from './vista-informe';

// Chat de una consulta. Abierta: la acción principal es Grabar (fija abajo, con Escribir al lado); los datos se corrigen
// en "Cambiar datos" y lo demás (en vivo, adjuntar, sugerencias, faltantes, pendientes) está en "Más opciones".
// Cerrada: el informe y solo notas posteriores.
@Component({
  selector: 'app-consulta',
  imports: [Adjuntar, CambiarDatos, Chat, DatePipe, EnVivo, Faltantes, NoCargo, NotaDeVoz, Pendientes, RouterLink, Sugerencias, VistaInforme, Volver],
  host: { '(window:beforeunload)': 'alCerrarPestana($event)' },
  template: `
    <main class="pagina">
      @if (!enVivo()) {
        <app-volver [a]="['/pacientes', pacienteId()]" texto="Volver al paciente" />
      }
      @if (falla()) {
        <h1>Consulta</h1>
        <app-no-cargo texto="No se pudo cargar la consulta." [cargando]="recargando()" (reintentar)="recargar()" />
      } @else if (datos(); as c) {
        <div class="encabezado">
          <h1>{{ nombre() }}</h1>
          @if (enVivo()) {
            <span class="secundario">Terminá la grabación en vivo para cerrar</span>
          } @else if (!cerrada()) {
            <a class="boton-secundario" routerLink="cerrar">Cerrar consulta</a>
          }
        </div>
        <p class="secundario">{{ c.fecha.toDate() | date: 'dd/MM/yyyy HH:mm' }} · {{ c.tipo }}{{ c.tipoHistoria ? ' · ' + c.tipoHistoria : '' }}{{ c.motivo ? ' · ' + c.motivo : '' }}</p>
        @if (avisoVinculo) {
          <p class="aviso-vinculo" role="alert">{{ avisoVinculo }}</p>
        }
        @if (!cerrada()) {
          <app-cambiar-datos [pacienteId]="pacienteId()" [consulta]="c" />
        }
        @if (cerrada()) {
          <p class="secundario" role="status">
            Consulta cerrada el {{ c.cerrada?.toDate() | date: 'dd/MM/yyyy HH:mm' }}. Solo se pueden agregar notas posteriores.
          </p>
          @if (c.informe; as informe) {
            <section class="informe">
              <h2>Informe</h2>
              <app-vista-informe [informe]="informe" />
            </section>
          }
        }
        @if (cerrada()) {
          <app-pendientes [pacienteId]="pacienteId()" [consultaId]="consultaId()" [abierta]="false" />
        } @else {
          <!-- Con el modo en vivo grabando queda abierto: ahí está su botón para detener -->
          <details class="mas-opciones" [open]="masOpciones() || enVivo()" (toggle)="masOpciones.set($any($event.target).open)">
            <summary>
              Más opciones
              <span class="cantidades">{{ faltan() === 1 ? '1 sección falta' : faltan() + ' secciones faltan' }} · {{ cantidadPendientes() === 1 ? '1 pendiente' : cantidadPendientes() + ' pendientes' }}</span>
            </summary>
            <app-faltantes [secciones]="titulos()" [cubiertas]="c.seccionesCubiertas ?? []" (cambiar)="marcar([$event.titulo], $event.cubierta)" />
            <app-pendientes [pacienteId]="pacienteId()" [consultaId]="consultaId()" [abierta]="true" />
            <app-en-vivo [pacienteId]="pacienteId()" [secciones]="plantilla().secciones" (transcripto)="enviar($event, 'vivo')" (faltantes)="guardarFaltantes($event)" (activa)="enVivo.set($event)" />
            <details class="adjuntar">
              <summary>Adjuntar estudio (foto o PDF)</summary>
              <app-adjuntar [pacienteId]="pacienteId()" [consultaId]="consultaId()" />
            </details>
            <details class="adjuntar">
              <summary>Sugerencias según las guías</summary>
              <app-sugerencias [pacienteId]="pacienteId()" [consulta]="textoConsulta()" />
            </details>
          </details>
        }
        <app-chat
          #chat
          [escrituraPlegada]="!cerrada()"
          [abrirArriba]="cerrada()"
          [grabando]="nota.grabando()"
          [mensajes]="notas() ?? []"
          [sinMensajes]="notas() ? conexion.siVacio('Todavía no hay notas.') : 'Cargando...'"
          [placeholder]="cerrada() ? 'Nota posterior' : 'Escribí una nota de la consulta'"
          [aviso]="aviso()"
          (enviar)="enviar($event)"
        >
          <app-nota-de-voz
            #nota
            [principal]="!cerrada() && !chat.escribiendo()"
            [secciones]="cerrada() ? [] : plantilla().secciones"
            (transcripta)="notaDeVoz($event)"
            (escribir)="chat.abrirEscritura()"
          />
        </app-chat>
      } @else {
        <p class="secundario" role="status">Cargando la consulta...</p>
      }
    </main>
  `,
  styles: `
    // Grabar queda abajo, al alcance del pulgar, aunque haya pocos mensajes: el chat ocupa lo que sobra de la pantalla
    .pagina {
      display: flex;
      flex-direction: column;
      min-height: calc(100dvh - env(safe-area-inset-top, 0px));
    }
    app-chat {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .mas-opciones,
    .adjuntar {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    .mas-opciones > summary {
      min-height: 44px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 0.5rem;
      cursor: pointer;
      font-weight: 600;
    }
    .cantidades {
      font-weight: 400;
      color: var(--color-gray-text);
    }
    .mas-opciones > :not(summary) {
      margin-top: 1rem;
    }
    .aviso-vinculo {
      color: var(--color-aviso);
    }
    .informe {
      padding: 0.75rem 1rem;
      margin-bottom: 1rem;
      background: var(--color-surface);
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
  `,
})
export class PaginaConsulta {
  private readonly consultas = inject(ConsultasService);
  private readonly router = inject(Router);
  private readonly pendientes = inject(PendientesService);
  private readonly pacientes = inject(PacientesService);
  protected readonly conexion = inject(Conexion);

  readonly pacienteId = input.required<string>();
  readonly consultaId = input.required<string>();

  private readonly ids = computed(() => ({ pacienteId: this.pacienteId(), consultaId: this.consultaId() }));
  protected readonly consulta = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.consulta(params.pacienteId, params.consultaId) });
  protected readonly mensajes = rxResource({ params: this.ids, stream: ({ params }) => this.consultas.mensajes(params.pacienteId, params.consultaId) });
  private readonly paciente = rxResource({ params: () => this.pacienteId(), stream: ({ params }) => this.pacientes.paciente(params) });
  // value() de un recurso con error lanza una excepción: se lee solo si hay valor
  protected readonly datos = computed(() => (this.consulta.hasValue() ? this.consulta.value() : undefined));
  protected readonly notas = computed(() => (this.mensajes.hasValue() ? this.mensajes.value() : undefined));
  // Sin el nombre igual se puede documentar
  protected readonly nombre = computed(() => (this.paciente.hasValue() ? this.paciente.value()?.nombre : undefined) ?? 'Consulta');
  protected readonly falla = computed(() => !!this.consulta.error() || !!this.mensajes.error());
  protected readonly recargando = computed(() => this.consulta.isLoading() || this.mensajes.isLoading());
  protected readonly cerrada = computed(() => this.datos()?.estado === 'cerrada');
  // Las consultas de la v1 no tienen plantilla copiada
  protected readonly plantilla = computed(() => this.datos()?.plantilla ?? PLANTILLA_SIN_TIPO);
  protected readonly titulos = computed(() => this.plantilla().secciones.map((s) => s.titulo));
  protected readonly textoConsulta = computed(() => [this.datos()?.motivo, ...(this.notas() ?? []).map((m) => m.texto)].join('\n'));
  protected readonly aviso = signal('');
  // Con la grabación en vivo en curso no se cierra ni se vuelve al paciente: salir de la página perdería lo último grabado
  protected readonly enVivo = signal(false);
  protected readonly masOpciones = signal(false);
  protected readonly faltan = computed(() => this.titulos().filter((t) => !(this.datos()?.seccionesCubiertas ?? []).includes(t)).length);
  private readonly pendientesVista = viewChild(Pendientes);
  protected readonly cantidadPendientes = computed(() => this.pendientesVista()?.cantidad() ?? 0);
  private readonly notaVista = viewChild(NotaDeVoz);
  // Lo mira sinGrabacionEnCurso (salir-grabando.ts) antes de salir de la página
  readonly grabando = computed(() => this.enVivo() || !!this.notaVista()?.conAudio());
  // Desde la agenda, si la consulta se abrió pero no quedó vinculada a la cita (nueva-consulta.ts)
  protected readonly avisoVinculo = (this.router.currentNavigation()?.extras.state?.['aviso'] as string | undefined) ?? '';

  constructor() {
    // En la consulta abierta manda la grabación: sin barra de navegación (también mientras carga, para que no salte)
    inject(Barra).ocultarMientras(() => !this.cerrada());
    const registro = inject(RegistroService);
    effect(() => void registro.registrar('ver', 'consulta', this.ids().consultaId, this.ids().pacienteId));
  }

  protected recargar() {
    for (const dato of [this.consulta, this.mensajes]) if (dato.error()) dato.reload();
  }

  protected alCerrarPestana(evento: BeforeUnloadEvent) {
    if (this.grabando()) evento.preventDefault();
  }

  protected enviar(texto: string, origen: MensajeConsulta['origen'] = 'texto') {
    return this.consultas.enviarMensaje(this.pacienteId(), this.consultaId(), texto, this.cerrada(), origen);
  }

  // Secciones cubiertas y pendientes que salen del dictado (nota de voz o modo en vivo)
  protected async guardarFaltantes({ secciones, pendientes }: FaltantesDictados) {
    try {
      if (secciones.length && !this.cerrada()) await this.marcar(secciones);
      for (const pendiente of pendientes) await this.pendientes.crear(this.pacienteId(), this.consultaId(), pendiente, 'ia');
    } catch (error) {
      console.error(error);
      this.aviso.set('La nota se guardó, pero no las secciones cubiertas o los pendientes del dictado.');
    }
  }

  protected marcar(titulos: string[], cubiertas = true) {
    return this.consultas.marcarSecciones(this.pacienteId(), this.consultaId(), titulos, cubiertas);
  }

  // Lo dictado se guarda; en la misma transcripción vienen las secciones cubiertas y los pendientes (consulta abierta).
  // Si la médica pidió cerrar ("terminó la consulta, guardala y generá el informe"), se abre la revisión con el informe
  // ya generado. En una consulta cerrada el pedido no aplica.
  protected async notaDeVoz({ texto, cerrar, ...faltantes }: NotaTranscripta) {
    this.aviso.set('');
    if (texto) await this.enviar(texto, 'voz');
    await this.guardarFaltantes(faltantes);
    if (cerrar && this.enVivo()) this.aviso.set('Terminá la grabación en vivo para cerrar la consulta.');
    else if (cerrar && !this.cerrada()) {
      await this.router.navigate(['/pacientes', this.pacienteId(), 'consultas', this.consultaId(), 'cerrar']);
    }
  }
}

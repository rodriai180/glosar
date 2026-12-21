import { formatDate } from '@angular/common';
import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ClaveService } from '../cifrado/clave.service';
import { ErrorIa, Faltantes, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { IndicadorUso } from '../ia/indicador-uso';
import { PacientesService } from '../pacientes/pacientes.service';
import { Seccion } from '../shared/modelo';
import { GrabadoraEnTramos } from './grabadora-en-tramos';

export const DURACION_TRAMO = 60_000;
export const TRAMOS_POR_FALTANTES = 3;

// Modo en vivo (parte 28): graba la consulta en tramos de 60 segundos. Cada tramo se transcribe y se emite en orden;
// cada 3 tramos, una llamada con el texto de esos tramos actualiza los faltantes y los pendientes. Un tramo que falla
// se reintenta una vez y, si no, se avisa sin cortar la grabación. Grabar cuenta como uso para el bloqueo por inactividad:
// la médica está presente aunque no toque la pantalla. Si se agota la IA del día, la grabación se detiene
@Component({
  selector: 'app-en-vivo',
  imports: [IndicadorUso],
  template: `
    @if (estado() === 'inactiva') {
      <button class="boton-secundario" type="button" (click)="empezar()">Consulta en vivo</button>
    } @else if (estado() === 'procesando') {
      <p role="status">Guardando lo último grabado...</p>
    } @else {
      <div class="panel">
        <p role="status">
          <strong>{{ estado() === 'grabando' ? 'Grabando en vivo' : 'En pausa' }}</strong>
          · Llamadas a la IA en esta sesión: {{ llamadas() }} · <app-indicador-uso />
        </p>
        @if (estado() === 'grabando') {
          <button class="boton-secundario" type="button" (click)="pausar()">Pausar</button>
        } @else {
          <button class="boton-secundario" type="button" (click)="reanudar()">Reanudar</button>
        }
        <button class="boton" type="button" (click)="terminar()">Terminar</button>
      </div>
    }
    @if (aviso()) {
      <p class="aviso" role="alert">{{ aviso() }}</p>
    }
  `,
  styles: `
    .panel {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }
    .panel p {
      flex-basis: 100%;
      margin: 0;
    }
    .aviso {
      color: var(--color-aviso);
    }
  `,
})
export class EnVivo {
  private readonly grabadora = inject(GrabadoraEnTramos);
  private readonly ia = inject(IaService);
  private readonly pacientes = inject(PacientesService);
  private readonly clave = inject(ClaveService);

  readonly pacienteId = input.required<string>();
  readonly secciones = input.required<Seccion[]>();
  // El texto de cada tramo, en el orden en que se grabó
  readonly transcripto = output<string>();
  readonly faltantes = output<Faltantes>();
  // Desde que empieza hasta que se procesó el último tramo: mientras tanto la consulta no se cierra
  readonly activa = output<boolean>();

  protected readonly estado = signal<'inactiva' | 'grabando' | 'pausada' | 'procesando'>('inactiva');
  protected readonly llamadas = signal(0);
  protected readonly aviso = signal('');

  private reloj?: ReturnType<typeof setTimeout>;
  // Los tramos se procesan de a uno, así los mensajes quedan en orden
  private cola = Promise.resolve();
  private tramos = 0;
  private sinFaltantes: string[] = [];
  private agotada = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.reloj);
      this.grabadora.cerrar();
    });
  }

  protected async empezar() {
    this.aviso.set('');
    try {
      await this.grabadora.abrir();
    } catch (error) {
      console.error(error);
      this.aviso.set((error as DOMException).name === 'NotAllowedError' ? 'No hay permiso para usar el micrófono.' : 'No se pudo usar el micrófono.');
      return;
    }
    this.llamadas.set(0);
    this.agotada = false;
    this.tramos = 0;
    this.sinFaltantes = [];
    this.activa.emit(true);
    this.grabar();
  }

  private grabar() {
    this.estado.set('grabando');
    this.clave.enUso();
    this.grabadora.empezarTramo();
    this.reloj = setTimeout(() => void this.cortar(true), DURACION_TRAMO);
  }

  // stop() es sincrónico: se sigue grabando sin esperar el audio del tramo cortado
  private cortar(seguir: boolean) {
    clearTimeout(this.reloj);
    const audio = this.grabadora.cortarTramo();
    if (seguir) this.grabar();
    this.cola = this.cola.then(async () => this.procesar(await audio));
  }

  protected pausar() {
    this.estado.set('pausada');
    return this.cortar(false);
  }

  protected reanudar() {
    this.grabar();
  }

  // Lo que quedó sin actualizar en faltantes se manda al terminar
  protected async terminar() {
    if (this.estado() === 'grabando') this.cortar(false);
    this.detener();
    this.estado.set('procesando');
    await this.cola;
    if (this.sinFaltantes.length) await this.actualizarFaltantes();
    this.estado.set('inactiva');
    this.activa.emit(false);
  }

  private detener() {
    clearTimeout(this.reloj);
    this.estado.set('inactiva');
    this.grabadora.cerrar();
  }

  private async procesar(audio: Blob) {
    if (this.agotada) return;
    const texto = await this.transcribir(audio);
    if (this.agotada) return;
    if (texto) {
      this.transcripto.emit(texto);
      this.sinFaltantes.push(texto);
    }
    this.tramos++;
    if (this.tramos % TRAMOS_POR_FALTANTES === 0 && this.sinFaltantes.length) await this.actualizarFaltantes();
  }

  // La hora es la del momento en que se avisa: el tramo perdido es el último minuto antes de eso
  private async transcribir(audio: Blob) {
    for (let intento = 1; ; intento++) {
      this.llamadas.update((n) => n + 1);
      try {
        return (await this.ia.transcribir(audio)).texto;
      } catch (error) {
        console.error(error);
        if (error instanceof ErrorIa && error.message === MENSAJE_AGOTADO) {
          this.agotada = true;
          this.detener();
          this.aviso.set(`${MENSAJE_AGOTADO} La grabación en vivo se detuvo.`);
          this.activa.emit(false);
          return '';
        }
        if (intento === 2) {
          const motivo = error instanceof ErrorIa ? error.message : 'No se pudo transcribir.';
          this.aviso.set(`${motivo} Se perdió un tramo (${formatDate(new Date(), 'HH:mm', 'en-US')}); la grabación sigue.`);
          return '';
        }
      }
    }
  }

  private async actualizarFaltantes() {
    try {
      const seudonimos = await firstValueFrom(this.pacientes.seudonimos(this.pacienteId()));
      this.llamadas.update((n) => n + 1);
      const faltantes = await this.ia.faltantes(this.sinFaltantes.join('\n'), this.secciones(), seudonimos);
      this.sinFaltantes = [];
      this.faltantes.emit(faltantes);
    } catch (error) {
      console.error(error);
      this.aviso.set('No se pudieron actualizar las secciones que faltan; se vuelve a probar en los próximos tramos.');
    }
  }
}

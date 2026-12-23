import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ErrorGoogle, GoogleCalendarService } from '../calendario/google-calendar.service';
import { ErrorIa, NotaTranscripta } from '../ia/ia.service';
import { Chat } from '../shared/chat';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { AsistenteService } from './asistente.service';

// Google rechazó el permiso (401) y el servicio se desconectó: la cita falla antes de guardarse. Con otro error de Google
// sigue conectado y reconectar no lo arregla: va el mensaje general
export const MENSAJE_RECONECTAR_GOOGLE =
  'Google Calendar se desconectó y la cita no se guardó. Andá a Agenda, tocá «Conectar Google Calendar» y pedila de nuevo.';

// Un toque deja el pedido escrito para completarlo (o enviarlo tal cual)
export const EJEMPLOS = [
  { etiqueta: '¿A quién veo hoy?', texto: '¿A quién veo hoy?' },
  { etiqueta: 'Agendar a un paciente', texto: 'Agendá a ' },
  { etiqueta: 'Abrir una consulta nueva', texto: 'Abrí una consulta nueva para ' },
];

// Chat de órdenes a la app, fuera de los pacientes. Como en la consulta, la acción principal es grabar el pedido
@Component({
  selector: 'app-asistente',
  imports: [Chat, NotaDeVoz],
  template: `
    <main class="pagina">
      <h1>Asistente</h1>
      @if (!asistente.mensajes().length) {
        <p class="secundario">Grabá tu pedido o tocá un ejemplo para escribirlo.</p>
        <ul class="ejemplos">
          @for (ejemplo of ejemplos; track ejemplo.etiqueta) {
            <li><button class="boton-secundario" type="button" (click)="chat.abrirEscritura(ejemplo.texto)">{{ ejemplo.etiqueta }}</button></li>
          }
        </ul>
      }
      <app-chat #chat escrituraPlegada [grabando]="nota.grabando()" [mensajes]="asistente.mensajes()" sinMensajes="" placeholder="Pedile algo al asistente" [aviso]="aviso()" (enviar)="enviar($event)">
        <app-nota-de-voz #nota [principal]="!chat.escribiendo()" (transcripta)="notaDeVoz($event)" (escribir)="chat.abrirEscritura()" />
      </app-chat>
    </main>
  `,
  styles: `
    /* En el celular, Grabar queda abajo, sobre la barra, al alcance del pulgar (como en la consulta) */
    .pagina {
      display: flex;
      flex-direction: column;
    }
    @media (max-width: 767.98px) {
      .pagina {
        min-height: calc(100dvh - env(safe-area-inset-top, 0px) - var(--franja-menu) - 4.25rem - env(safe-area-inset-bottom, 0px));
      }
    }
    app-chat {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .ejemplos {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0 0 1rem;
      padding: 0;
      list-style: none;

      .boton-secundario {
        width: 100%;
        text-align: left;
      }
    }
  `,
})
export class Asistente {
  private readonly router = inject(Router);
  private readonly google = inject(GoogleCalendarService);
  protected readonly asistente = inject(AsistenteService);
  protected readonly aviso = signal('');
  protected readonly ejemplos = EJEMPLOS;

  protected async enviar(texto: string) {
    this.aviso.set('El asistente está trabajando...');
    try {
      const destino = await this.asistente.enviar(texto);
      this.aviso.set('');
      if (destino) await this.router.navigate(destino.ruta, { queryParams: destino.queryParams });
    } catch (error) {
      console.error(error);
      if (error instanceof ErrorGoogle && !this.google.conectado()) this.aviso.set(MENSAJE_RECONECTAR_GOOGLE);
      else this.aviso.set(error instanceof ErrorIa ? error.message : 'No se pudo completar el pedido. Probá de nuevo.');
    }
  }

  // En este chat el pedido de cerrar una consulta no aplica: se usa solo el texto
  protected notaDeVoz({ texto }: NotaTranscripta) {
    if (texto) void this.enviar(texto);
  }
}

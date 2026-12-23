import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ErrorIa, NotaTranscripta } from '../ia/ia.service';
import { Chat } from '../shared/chat';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { AsistenteService } from './asistente.service';

// Chat de órdenes a la app, fuera de los pacientes, por texto o por voz
@Component({
  selector: 'app-asistente',
  imports: [Chat, NotaDeVoz],
  template: `
    <main class="pagina">
      <h1>Asistente</h1>
      <p class="secundario">Pedile cosas como "agendame a María el martes a las 10", "abrí una consulta nueva para Juan" o "¿a quién veo hoy?".</p>
      <app-chat #chat [mensajes]="asistente.mensajes()" placeholder="Pedile algo al asistente" [aviso]="aviso()" (enviar)="enviar($event)">
        <app-nota-de-voz (transcripta)="notaDeVoz($event)" (escribir)="chat.abrirEscritura()" />
      </app-chat>
    </main>
  `,
})
export class Asistente {
  private readonly router = inject(Router);
  protected readonly asistente = inject(AsistenteService);
  protected readonly aviso = signal('');

  protected async enviar(texto: string) {
    this.aviso.set('El asistente está trabajando...');
    try {
      const destino = await this.asistente.enviar(texto);
      this.aviso.set('');
      if (destino) await this.router.navigate(destino.ruta, { queryParams: destino.queryParams });
    } catch (error) {
      console.error(error);
      this.aviso.set(error instanceof ErrorIa ? error.message : 'No se pudo completar el pedido. Probá de nuevo.');
    }
  }

  // En este chat el pedido de cerrar una consulta no aplica: se usa solo el texto
  protected notaDeVoz({ texto }: NotaTranscripta) {
    if (texto) void this.enviar(texto);
  }
}

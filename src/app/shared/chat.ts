import { DatePipe } from '@angular/common';
import { afterRenderEffect, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Timestamp } from 'firebase/firestore';
import { Autor, MensajeConsulta } from './modelo';

export interface MensajeChat {
  id: string;
  autor: Autor;
  texto: string;
  creado: Timestamp | null;
  posterior?: boolean;
  origen?: MensajeConsulta['origen'];
}

// Lista de mensajes y caja de texto. Lo usan el chat del paciente y el de la consulta.
@Component({
  selector: 'app-chat',
  imports: [DatePipe, FormsModule],
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
})
export class Chat {
  readonly mensajes = input.required<MensajeChat[]>();
  readonly placeholder = input('Escribí un mensaje');
  // Estado o error que se muestra arriba de la caja de texto (por ejemplo, la IA respondiendo)
  readonly aviso = input('');
  readonly enviar = output<string>();

  protected readonly texto = signal('');
  private readonly final = viewChild.required<ElementRef<HTMLElement>>('final');

  constructor() {
    // Mostrar siempre el último mensaje
    afterRenderEffect(() => {
      this.mensajes();
      this.final().nativeElement.scrollIntoView({ block: 'end' });
    });
  }

  protected enviarTexto() {
    const texto = this.texto().trim();
    if (!texto) return;
    this.enviar.emit(texto);
    this.texto.set('');
  }
}

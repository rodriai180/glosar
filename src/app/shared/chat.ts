import { DatePipe } from '@angular/common';
import { afterNextRender, afterRenderEffect, booleanAttribute, Component, computed, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';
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

// Lista de mensajes y caja de texto. Lo usan el chat del paciente, el de la consulta y el asistente.
// Con escrituraPlegada (consulta abierta) la acción principal es la proyectada (Grabar) y la caja aparece al tocar Escribir
@Component({
  selector: 'app-chat',
  imports: [DatePipe, FormsModule],
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
})
export class Chat {
  readonly mensajes = input.required<MensajeChat[]>();
  readonly placeholder = input('Escribí un mensaje');
  // Lo que dice la lista vacía; sin texto no muestra nada (el asistente muestra ejemplos en su lugar)
  readonly sinMensajes = input('Todavía no hay mensajes.');
  // Estado o error que se muestra arriba de la caja de texto (por ejemplo, la IA respondiendo)
  readonly aviso = input('');
  readonly escrituraPlegada = input(false, { transform: booleanAttribute });
  // Mientras graba no se ofrece escribir: queda solo Detener
  readonly grabando = input(false, { transform: booleanAttribute });
  // La consulta cerrada se abre para leer el informe, que está arriba: baja solo con una nota nueva
  readonly abrirArriba = input(false, { transform: booleanAttribute });
  readonly enviar = output<string>();

  protected readonly texto = signal('');
  readonly escribiendo = signal(false);
  protected readonly plegada = computed(() => this.escrituraPlegada() && !this.escribiendo());
  private readonly caja = viewChild<ElementRef<HTMLTextAreaElement>>('caja');
  private readonly injector = inject(Injector);
  private readonly final = viewChild.required<ElementRef<HTMLElement>>('final');

  constructor() {
    // Mostrar siempre el último mensaje
    let vistos = 0;
    afterRenderEffect(() => {
      const cantidad = this.mensajes().length;
      const primeraVez = !vistos;
      vistos = cantidad;
      if (this.abrirArriba() && primeraVez) return;
      this.final().nativeElement.scrollIntoView({ block: 'end' });
    });
  }

  // La médica pidió escribir: la caja aparece con el foco, y con el texto de un ejemplo si lo eligió
  abrirEscritura(texto?: string) {
    this.escribiendo.set(true);
    if (texto) this.texto.set(texto);
    afterNextRender(
      () => {
        const caja = this.caja()?.nativeElement;
        caja?.focus();
        caja?.setSelectionRange(caja.value.length, caja.value.length);
      },
      { injector: this.injector },
    );
  }

  protected enviarTexto() {
    const texto = this.texto().trim();
    if (!texto) return;
    this.enviar.emit(texto);
    this.texto.set('');
    this.escribiendo.set(false);
  }
}

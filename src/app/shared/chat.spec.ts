import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Timestamp } from 'firebase/firestore';
import { Chat, MensajeChat } from './chat';

@Component({
  imports: [Chat],
  template: `<app-chat [mensajes]="mensajes()" (enviar)="enviados.push($event)" />`,
})
class Anfitrion {
  readonly mensajes = signal<MensajeChat[]>([]);
  readonly enviados: string[] = [];
}

describe('Chat', () => {
  // ngModel dentro de un form se registra en una microtarea: esperar antes de escribir
  async function crear(mensajes: MensajeChat[]) {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.componentInstance.mensajes.set(mensajes);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    return { fixture, elemento, textarea: elemento.querySelector('textarea')!, boton: elemento.querySelector('button')! };
  }

  const creado = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));

  it('muestra los mensajes en orden y marca las notas posteriores', async () => {
    const { elemento } = await crear([
      { id: '1', autor: 'medica', texto: 'Primero', creado },
      { id: '2', autor: 'medica', texto: 'Después del cierre', creado, posterior: true },
    ]);
    const items = [...elemento.querySelectorAll('li')];
    expect(items.map((li) => li.querySelector('p')?.textContent)).toEqual(['Primero', 'Después del cierre']);
    expect(items[0].textContent).not.toContain('Nota posterior');
    expect(items[1].textContent).toContain('Nota posterior');
    expect(items[0].textContent).toContain('18/12 10:30');
  });

  it('sin mensajes muestra un aviso', async () => {
    expect((await crear([])).elemento.textContent).toContain('Todavía no hay mensajes.');
  });

  it('envía el texto sin espacios de más y vacía la caja', async () => {
    const { fixture, textarea, boton } = await crear([]);
    expect(boton.disabled).toBe(true);
    textarea.value = '  Dolor lumbar  ';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(boton.disabled).toBe(false);
    boton.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.enviados).toEqual(['Dolor lumbar']);
    expect(textarea.value).toBe('');
  });
});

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

  it('baja al último mensaje; con abrirArriba, solo cuando llega uno nuevo', async () => {
    const bajar = vi.fn();
    Element.prototype.scrollIntoView = bajar;
    const uno: MensajeChat = { id: '1', autor: 'medica', texto: 'Uno', creado };
    const entrar = async (abrirArriba: boolean) => {
      bajar.mockClear();
      const fixture = TestBed.createComponent(Chat);
      fixture.componentRef.setInput('abrirArriba', abrirArriba);
      fixture.componentRef.setInput('mensajes', []);
      await fixture.whenStable();
      fixture.componentRef.setInput('mensajes', [uno]);
      await fixture.whenStable();
      return fixture;
    };
    await entrar(false);
    expect(bajar).toHaveBeenCalled();
    const cerrada = await entrar(true);
    expect(bajar).not.toHaveBeenCalled();
    cerrada.componentRef.setInput('mensajes', [uno, { ...uno, id: '2' }]);
    await cerrada.whenStable();
    expect(bajar).toHaveBeenCalledOnce();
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

@Component({
  imports: [Chat],
  template: `<app-chat [mensajes]="[]" escrituraPlegada (enviar)="enviados.push($event)"><button type="button">Grabar</button></app-chat>`,
})
class AnfitrionPlegado {
  readonly enviados: string[] = [];
}

describe('Chat con la escritura plegada', () => {
  it('muestra la acción proyectada y "Escribir"; al tocarlo aparece la caja con el foco, y al enviar se pliega', async () => {
    const fixture = TestBed.createComponent(AnfitrionPlegado);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const botones = () => [...elemento.querySelectorAll('form button')].map((b) => b.textContent!.trim());
    expect(elemento.querySelector('textarea')).toBeNull();
    expect(botones()).toEqual(['Grabar', 'Escribir']);

    [...elemento.querySelectorAll<HTMLButtonElement>('form button')].find((b) => b.textContent!.trim() === 'Escribir')!.click();
    await fixture.whenStable();
    const textarea = elemento.querySelector('textarea')!;
    expect(document.activeElement).toBe(textarea);
    expect(botones()).toEqual(['Volver a grabar', 'Grabar', 'Enviar']);

    textarea.value = 'Sin fiebre';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(fixture.componentInstance.enviados).toEqual(['Sin fiebre']);
    expect(elemento.querySelector('textarea')).toBeNull();
  });
});

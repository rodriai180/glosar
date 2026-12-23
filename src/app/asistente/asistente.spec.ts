import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { ErrorGoogle, GoogleCalendarService } from '../calendario/google-calendar.service';
import { ErrorIa, IaService } from '../ia/ia.service';
import { Chat } from '../shared/chat';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { Asistente, EJEMPLOS, MENSAJE_RECONECTAR_GOOGLE } from './asistente';
import { AsistenteService } from './asistente.service';

describe('Asistente', () => {
  const asistente = { mensajes: signal([]), enviar: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AsistenteService, useValue: asistente }, { provide: IaService, useValue: {} }],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Asistente);
    await fixture.whenStable();
    const escribir = async (texto: string) => {
      fixture.debugElement.query(By.directive(Chat)).componentInstance.enviar.emit(texto);
      await fixture.whenStable();
    };
    return { fixture, elemento: fixture.nativeElement as HTMLElement, escribir, navegar };
  }

  beforeEach(() => {
    asistente.enviar.mockReset().mockResolvedValue(null);
  });

  it('manda la orden y, si lleva a otra pantalla, va ahí', async () => {
    asistente.enviar.mockResolvedValue({ ruta: ['/pacientes', 'pj', 'consultas', 'nueva'], queryParams: { motivo: 'Control' } });
    const { escribir, navegar } = await abrir();
    await escribir('abrí una consulta nueva para Juan');
    expect(asistente.enviar).toHaveBeenCalledWith('abrí una consulta nueva para Juan');
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pj', 'consultas', 'nueva'], { queryParams: { motivo: 'Control' } });
  });

  it('muestra el error de la IA', async () => {
    asistente.enviar.mockRejectedValue(new ErrorIa('Se agotó el uso de IA de hoy.'));
    const { elemento, escribir } = await abrir();
    await escribir('¿a quién veo hoy?');
    expect(elemento.querySelector('[role=status]')!.textContent).toContain('Se agotó el uso de IA de hoy.');
  });

  it('si Google Calendar se desconectó, dice que hay que reconectarlo', async () => {
    asistente.enviar.mockRejectedValue(new ErrorGoogle('Google Calendar respondió 401'));
    const { elemento, escribir } = await abrir();
    await escribir('agendá a Juan mañana a las 10');
    const aviso = elemento.querySelector('[role=status]')!.textContent!;
    expect(aviso).toContain(MENSAJE_RECONECTAR_GOOGLE);
    expect(aviso).not.toContain('401');
  });

  it('otro error de Google, todavía conectado, no pide reconectar', async () => {
    asistente.enviar.mockRejectedValue(new ErrorGoogle('Google Calendar respondió 500'));
    const { elemento, escribir } = await abrir();
    vi.spyOn(TestBed.inject(GoogleCalendarService), 'conectado').mockReturnValue(true);
    await escribir('agendá a Juan mañana a las 10');
    const aviso = elemento.querySelector('[role=status]')!.textContent!;
    expect(aviso).toContain('No se pudo completar el pedido.');
    expect(aviso).not.toContain('500');
  });

  it('como en la consulta, Grabar es la acción principal y escribir queda plegado', async () => {
    const { fixture, elemento } = await abrir();
    expect(elemento.querySelector('app-chat textarea')).toBeNull();
    const grabar = elemento.querySelector<HTMLButtonElement>('app-nota-de-voz button')!;
    expect(grabar.textContent).toContain('Grabar');
    expect(grabar.className).toContain('boton');
    expect(grabar.className).not.toContain('boton-secundario');
    [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Escribir')!.click();
    await fixture.whenStable();
    expect(elemento.querySelector('app-chat textarea')).not.toBeNull();
    expect(elemento.querySelector('app-nota-de-voz button')!.className).toContain('boton-secundario');
  });

  it('tres ejemplos que se tocan y quedan escritos para completar o enviar', async () => {
    const { fixture, elemento } = await abrir();
    const ejemplos = [...elemento.querySelectorAll<HTMLButtonElement>('.ejemplos button')];
    expect(ejemplos.map((b) => b.textContent)).toEqual(EJEMPLOS.map((e) => e.etiqueta));
    expect(elemento.textContent).not.toContain('Todavía no hay mensajes.');
    ejemplos[1].click();
    await fixture.whenStable();
    const caja = elemento.querySelector<HTMLTextAreaElement>('app-chat textarea')!;
    expect(caja.value).toBe('Agendá a ');
    expect(document.activeElement).toBe(caja);
    expect(caja.selectionStart).toBe('Agendá a '.length);
    expect(asistente.enviar).not.toHaveBeenCalled();
  });

  it('con mensajes ya no muestra los ejemplos', async () => {
    asistente.mensajes.set([{ id: '0', autor: 'medica', texto: 'hola', creado: null }] as never);
    const { elemento } = await abrir();
    expect(elemento.querySelector('.ejemplos')).toBeNull();
    asistente.mensajes.set([]);
  });

  it('una nota de voz se manda como orden', async () => {
    const { fixture } = await abrir();
    fixture.debugElement.query(By.directive(NotaDeVoz)).componentInstance.transcripta.emit({ texto: '¿a quién veo hoy?', cerrar: false, secciones: [], pendientes: [] });
    await fixture.whenStable();
    expect(asistente.enviar).toHaveBeenCalledWith('¿a quién veo hoy?');
  });
});

describe('Asistente sin micrófono', () => {
  it('"Escribir la nota" lleva a la caja de texto', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AsistenteService, useValue: { mensajes: signal([]), enviar: vi.fn() } }, { provide: IaService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(Asistente);
    await fixture.whenStable();
    (fixture.debugElement.query(By.directive(NotaDeVoz)).componentInstance as NotaDeVoz).escribir.emit();
    await fixture.whenStable();
    expect(document.activeElement).toBe((fixture.nativeElement as HTMLElement).querySelector('app-chat textarea'));
  });
});

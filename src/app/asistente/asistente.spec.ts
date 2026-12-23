import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { signal } from '@angular/core';
import { ErrorIa, IaService } from '../ia/ia.service';
import { Chat } from '../shared/chat';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { Asistente } from './asistente';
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

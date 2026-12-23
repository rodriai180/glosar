import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of, throwError } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { GuiasService } from '../guias/guias.service';
import { ErrorIa, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { Chat } from '../shared/chat';
import { HistoriaService } from './historia.service';
import { PaginaPaciente } from './paciente';
import { PacientesService } from './pacientes.service';

describe('PaginaPaciente: chat general', () => {
  const paciente = { nombre: 'Ana Pérez', documento: '1', fechaNacimiento: null, telefono: null, creado: Timestamp.now() };
  const pacientes = { paciente: () => of(paciente), mensajes: () => of([]), enviarMensaje: vi.fn() };
  const historia = { historia: vi.fn() };
  const ia = { preguntar: vi.fn() };
  const registro = { registrar: vi.fn() };
  const guias = { responder: vi.fn() };

  async function abrirChat() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PacientesService, useValue: pacientes },
        { provide: ConsultasService, useValue: { consultas: () => of([]) } },
        { provide: HistoriaService, useValue: historia },
        { provide: IaService, useValue: ia },
        { provide: RegistroService, useValue: registro },
        { provide: GuiasService, useValue: guias },
      ],
    });
    const fixture = TestBed.createComponent(PaginaPaciente);
    fixture.componentRef.setInput('pacienteId', 'pa');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    [...elemento.querySelectorAll('nav button')].find((b) => b.textContent === 'Chat')!.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    const escribir = async (texto: string) => {
      fixture.debugElement.query(By.directive(Chat)).componentInstance.enviar.emit(texto);
      await fixture.whenStable();
    };
    return { elemento, escribir };
  }

  beforeEach(() => {
    pacientes.enviarMensaje.mockReset().mockResolvedValue(undefined);
    historia.historia.mockReset().mockResolvedValue('HISTORIA COMPLETA');
    ia.preguntar.mockReset().mockResolvedValue('## Resumen\n**Ana Pérez**: control el 02/12/2026.');
    registro.registrar.mockReset().mockResolvedValue(undefined);
    guias.responder.mockReset().mockResolvedValue('Menor a 130/80.\n\nFuente: Hipertensión (ESC, 2026), sección "Metas"');
  });

  it('abrir el paciente queda en el registro de accesos', async () => {
    await abrirChat();
    expect(registro.registrar).toHaveBeenCalledExactlyOnceWith('ver', 'paciente', 'pa', 'pa');
  });

  it('"resumime este paciente" manda la historia completa a la IA y guarda el resumen en texto plano', async () => {
    const { escribir } = await abrirChat();
    await escribir('resumime este paciente');
    expect(historia.historia).toHaveBeenCalledWith('pa');
    expect(ia.preguntar.mock.calls[0][0]).toContain('HISTORIA COMPLETA');
    expect(ia.preguntar.mock.calls[0][1].ocultar('Ana Pérez')).toBe('[PACIENTE]');
    expect(pacientes.enviarMensaje.mock.calls).toEqual([
      ['pa', 'resumime este paciente'],
      ['pa', 'Resumen\nAna Pérez: control el 02/12/2026.', 'ia'],
    ]);
  });

  it('una pregunta se responde con la historia y la respuesta queda en el chat', async () => {
    ia.preguntar.mockResolvedValue('La última consulta fue el 18/12/2026.');
    const { escribir } = await abrirChat();
    await escribir('¿cuándo fue la última consulta?');
    const pedido = ia.preguntar.mock.calls[0][0] as string;
    expect(pedido).toContain('Pregunta: ¿cuándo fue la última consulta?');
    expect(pedido).toContain('HISTORIA COMPLETA');
    expect(pacientes.enviarMensaje).toHaveBeenLastCalledWith('pa', 'La última consulta fue el 18/12/2026.', 'ia');
  });

  it('"según las guías" se responde solo con las guías, sin la historia', async () => {
    const { escribir } = await abrirChat();
    await escribir('Según las guías, meta de presión de Ana Pérez');
    expect(guias.responder.mock.calls[0][0]).toBe('Según las guías, meta de presión de Ana Pérez');
    expect(guias.responder.mock.calls[0][1].ocultar('Ana Pérez')).toBe('[PACIENTE]');
    expect(historia.historia).not.toHaveBeenCalled();
    expect(ia.preguntar).not.toHaveBeenCalled();
    expect(pacientes.enviarMensaje).toHaveBeenLastCalledWith('pa', 'Menor a 130/80.\n\nFuente: Hipertensión (ESC, 2026), sección "Metas"', 'ia');
  });

  it('una nota (sin pregunta ni pedido de resumen) solo se guarda', async () => {
    const { escribir } = await abrirChat();
    await escribir('Alérgica a la penicilina');
    await escribir('Se entregó guía de alimentación');
    expect(ia.preguntar).not.toHaveBeenCalled();
    expect(guias.responder).not.toHaveBeenCalled();
    expect(pacientes.enviarMensaje.mock.calls).toEqual([
      ['pa', 'Alérgica a la penicilina'],
      ['pa', 'Se entregó guía de alimentación'],
    ]);
  });

  it('si la IA no puede responder lo avisa en el chat', async () => {
    ia.preguntar.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { elemento, escribir } = await abrirChat();
    await escribir('resumime este paciente');
    expect(elemento.querySelector('app-chat [role=status]')!.textContent).toContain(MENSAJE_AGOTADO);
    expect(pacientes.enviarMensaje).toHaveBeenCalledOnce();
  });
});

describe('PaginaPaciente: consultas', () => {
  it('si algo del paciente no carga lo dice y "Reintentar" lo recupera', async () => {
    const consultas = vi.fn().mockReturnValueOnce(throwError(() => new Error('sin red'))).mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PacientesService, useValue: { paciente: () => of({ nombre: 'Ana Pérez', documento: '1' }), mensajes: () => of([]) } },
        { provide: ConsultasService, useValue: { consultas } },
        { provide: HistoriaService, useValue: {} },
        { provide: IaService, useValue: {} },
        { provide: RegistroService, useValue: { registrar: vi.fn() } },
        { provide: GuiasService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(PaginaPaciente);
    fixture.componentRef.setInput('pacienteId', 'pa');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudieron cargar los datos del paciente.');
    elemento.querySelector<HTMLButtonElement>('app-no-cargo button')!.click();
    await fixture.whenStable();
    expect(elemento.querySelector('h1')!.textContent).toBe('Ana Pérez');
    expect(elemento.textContent).toContain('Todavía no hay consultas.');
  });

  it('muestra fecha, tipo y motivo; una abierta se destaca con "Continuar"; Nueva consulta es la acción principal', async () => {
    const consulta = (id: string, estado: string, dia: number, motivo: string) => ({
      id,
      estado,
      motivo,
      tipo: 'Control',
      fecha: Timestamp.fromDate(new Date(2026, 11, dia, 9)),
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PacientesService, useValue: { paciente: () => of({ nombre: 'Ana Pérez', documento: '1' }), mensajes: () => of([]) } },
        { provide: ConsultasService, useValue: { consultas: () => of([consulta('c2', 'abierta', 22, 'Dolor lumbar'), consulta('c1', 'cerrada', 1, 'Presión')]) } },
        { provide: HistoriaService, useValue: {} },
        { provide: IaService, useValue: {} },
        { provide: RegistroService, useValue: { registrar: vi.fn() } },
        { provide: GuiasService, useValue: {} },
      ],
    });
    const fixture = TestBed.createComponent(PaginaPaciente);
    fixture.componentRef.setInput('pacienteId', 'pa');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tarjetas = [...elemento.querySelectorAll<HTMLAnchorElement>('.consultas a')];
    expect(tarjetas.map((a) => [...a.children].map((e) => e.textContent!.trim()).join(' '))).toEqual([
      '22/12/2026 · Control Dolor lumbar Abierta · Continuar',
      '01/12/2026 · Control Presión',
    ]);
    expect(tarjetas.map((a) => a.classList.contains('abierta'))).toEqual([true, false]);
    const nueva = elemento.querySelector<HTMLAnchorElement>('a.boton.nueva-consulta')!;
    expect(nueva.textContent!.trim()).toBe('Nueva consulta');
    expect(nueva.getAttribute('href')).toBe('/pacientes/pa/consultas/nueva');
  });
});

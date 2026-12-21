import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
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

  async function abrirChat() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: PacientesService, useValue: pacientes },
        { provide: ConsultasService, useValue: { consultas: () => of([]) } },
        { provide: HistoriaService, useValue: historia },
        { provide: IaService, useValue: ia },
        { provide: RegistroService, useValue: registro },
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

  it('una nota (sin pregunta ni pedido de resumen) solo se guarda', async () => {
    const { escribir } = await abrirChat();
    await escribir('Alérgica a la penicilina');
    expect(ia.preguntar).not.toHaveBeenCalled();
    expect(pacientes.enviarMensaje).toHaveBeenCalledExactlyOnceWith('pa', 'Alérgica a la penicilina');
  });

  it('si la IA no puede responder lo avisa en el chat', async () => {
    ia.preguntar.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { elemento, escribir } = await abrirChat();
    await escribir('resumime este paciente');
    expect(elemento.querySelector('app-chat [role=status]')!.textContent).toContain(MENSAJE_AGOTADO);
    expect(pacientes.enviarMensaje).toHaveBeenCalledOnce();
  });
});

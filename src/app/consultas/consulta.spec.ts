import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { IaService } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { PaginaConsulta } from './consulta';
import { ConsultasService } from './consultas.service';

describe('PaginaConsulta', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const consultas = { consulta: vi.fn(), mensajes: () => of([]), enviarMensaje: vi.fn() };
  const registro = { registrar: vi.fn() };

  async function abrir(estado: 'abierta' | 'cerrada', informe: unknown = null) {
    consultas.consulta.mockReturnValue(of({ fecha, tipo: 'Control', motivo: 'Dolor lumbar', estado, cerrada: estado === 'cerrada' ? fecha : null, informe }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ConsultasService, useValue: consultas }, { provide: IaService, useValue: {} }, { provide: RegistroService, useValue: registro }],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(PaginaConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    await fixture.whenStable();
    const dictar = async (texto: string, cerrar: boolean) => {
      fixture.debugElement.query(By.directive(NotaDeVoz)).componentInstance.transcripta.emit({ texto, cerrar });
      await fixture.whenStable();
    };
    return { elemento: fixture.nativeElement as HTMLElement, dictar, navegar };
  }

  beforeEach(() => {
    consultas.enviarMensaje.mockReset().mockResolvedValue(undefined);
    registro.registrar.mockReset().mockResolvedValue(undefined);
  });

  it('abrir la consulta queda en el registro de accesos', async () => {
    await abrir('abierta');
    expect(registro.registrar).toHaveBeenCalledExactlyOnceWith('ver', 'consulta', 'co', 'pa');
  });

  it('una nota normal se guarda como mensaje de voz y no dispara el cierre', async () => {
    const { dictar, navegar } = await abrir('abierta');
    await dictar('Sin fiebre', false);
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Sin fiebre', false, 'voz');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('"terminó la consulta, guardala y generá el informe" abre la revisión con el informe generado', async () => {
    const { dictar, navegar } = await abrir('abierta');
    await dictar('', true);
    expect(consultas.enviarMensaje).not.toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co', 'cerrar'], { queryParams: { generar: 1 } });
  });

  it('si la nota trae contenido y el pedido de cierre, guarda el contenido y después abre la revisión', async () => {
    const { dictar, navegar } = await abrir('abierta');
    await dictar('Indico reposo', true);
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Indico reposo', false, 'voz');
    expect(navegar).toHaveBeenCalled();
  });

  it('cerrada: muestra el informe y una nota de voz queda como nota posterior, sin cierre', async () => {
    const { elemento, dictar, navegar } = await abrir('cerrada', { texto: 'Motivo: dolor lumbar', plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado: fecha });
    expect(elemento.querySelector('.informe')!.textContent).toContain('Motivo: dolor lumbar');
    expect(elemento.textContent).not.toContain('Cerrar consulta');
    await dictar('Llamó para avisar que mejoró', true);
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Llamó para avisar que mejoró', true, 'voz');
    expect(navegar).not.toHaveBeenCalled();
  });
});

import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { ErrorIa, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLA_POR_DEFECTO, PlantillasService } from '../plantillas/plantillas.service';
import { seudonimosDe } from '../shared/seudonimos';
import { CerrarConsulta } from './cerrar-consulta';
import { ConsultasService } from './consultas.service';

describe('CerrarConsulta', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const consulta = { fecha, tipo: 'Control', motivo: 'Dolor lumbar', estado: 'abierta' };
  const mensajes = [{ autor: 'medica', origen: 'voz', texto: 'Dolor desde hace tres días', posterior: false, creado: fecha }];
  const propia = { id: 'p1', nombre: 'Control pediátrico', contenido: 'Peso:\nTalla:' };
  const consultas = { consulta: vi.fn(), mensajes: () => of(mensajes), cerrar: vi.fn() };
  const ia = { preguntar: vi.fn() };

  async function abrir(generar?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: consultas },
        { provide: IaService, useValue: ia },
        { provide: PacientesService, useValue: { seudonimos: () => of(seudonimosDe({ nombre: 'Ana Pérez', documento: '1.234.567-8', telefono: null, email: null, direccion: null })) } },
        { provide: PlantillasService, useValue: { plantillas: () => of([PLANTILLA_POR_DEFECTO, propia]), predeterminada: () => of('p1') } },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(CerrarConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    if (generar) fixture.componentRef.setInput('generar', generar);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const boton = (texto: string) => [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
    const tocar = async (texto: string) => {
      boton(texto).click();
      await fixture.whenStable();
    };
    return { fixture, elemento, boton, tocar, navegar };
  }

  beforeEach(() => {
    consultas.consulta.mockReset().mockReturnValue(of(consulta));
    consultas.cerrar.mockReset().mockResolvedValue(undefined);
    ia.preguntar.mockReset().mockResolvedValue('Peso: 20 kg\nTalla: Sin datos');
  });

  it('propone la plantilla predeterminada y no guarda nada hasta confirmar', async () => {
    const { elemento, tocar } = await abrir();
    expect(elemento.querySelector('select')!.value).toBe('p1');
    expect(elemento.querySelector('textarea')).toBeNull();

    await tocar('Generar informe');
    const pedido = ia.preguntar.mock.calls[0][0] as string;
    expect(pedido).toContain('Peso:\nTalla:');
    expect(pedido).toContain('Dolor desde hace tres días');
    // La IA recibe los seudónimos del paciente: el servicio de IA los aplica antes de mandar el pedido
    expect(ia.preguntar.mock.calls[0][1].ocultar('Ana Pérez')).toBe('[PACIENTE]');
    expect(elemento.querySelector('textarea')!.value).toBe('Peso: 20 kg\nTalla: Sin datos');
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('guarda el informe corregido por la médica al confirmar y vuelve a la consulta', async () => {
    const { fixture, elemento, tocar, navegar } = await abrir();
    await tocar('Generar informe');
    const textarea = elemento.querySelector('textarea')!;
    textarea.value = 'Peso: 21 kg\nTalla: Sin datos';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    await tocar('Confirmar y cerrar');
    expect(consultas.cerrar).toHaveBeenCalledWith('pa', 'co', { texto: 'Peso: 21 kg\nTalla: Sin datos', plantillaId: 'p1', plantillaNombre: 'Control pediátrico' });
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co']);
  });

  it('con la plantilla por defecto guarda plantillaId en null', async () => {
    const { fixture, elemento, tocar } = await abrir();
    const select = elemento.querySelector('select')!;
    select.value = PLANTILLA_POR_DEFECTO.id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await tocar('Generar informe');
    expect(ia.preguntar.mock.calls[0][0]).toContain(PLANTILLA_POR_DEFECTO.contenido);
    await tocar('Confirmar y cerrar');
    expect(consultas.cerrar.mock.calls[0][2]).toMatchObject({ plantillaId: null, plantillaNombre: 'Plantilla por defecto' });
  });

  it('desde el cierre por voz genera el informe sin tocar nada', async () => {
    const { elemento } = await abrir('1');
    expect(ia.preguntar).toHaveBeenCalledOnce();
    expect(elemento.querySelector('textarea')!.value).toBe('Peso: 20 kg\nTalla: Sin datos');
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('si la IA falla muestra el mensaje y no cierra', async () => {
    ia.preguntar.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { elemento, tocar } = await abrir();
    await tocar('Generar informe');
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain(MENSAJE_AGOTADO);
    expect(elemento.querySelector('textarea')).toBeNull();
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('una consulta ya cerrada no se vuelve a cerrar', async () => {
    consultas.consulta.mockReturnValue(of({ ...consulta, estado: 'cerrada' }));
    const { elemento } = await abrir('1');
    expect(elemento.textContent).toContain('Esta consulta ya está cerrada.');
    expect(ia.preguntar).not.toHaveBeenCalled();
  });
});

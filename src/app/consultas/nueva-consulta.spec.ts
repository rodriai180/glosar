import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { CitasService } from '../calendario/citas.service';
import { PlantillasService } from '../plantillas/plantillas.service';
import { DE_TIPO, PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { ConsultasService } from './consultas.service';
import { AVISO_SIN_VINCULO, NuevaConsulta } from './nueva-consulta';

describe('NuevaConsulta', () => {
  const propia = { id: 'p1', nombre: 'VGI corta', tipoHistoria: 'Geriatría (VGI)', secciones: [{ titulo: 'Motivo', instruccion: 'Motivo', campos: [] }] };
  const consultas = { crear: vi.fn(), consultas: vi.fn() };
  const citas = { vincularConsulta: vi.fn() };
  const copia = ({ id, nombre, secciones }: { id: string; nombre: string; secciones: unknown[] }) => ({ id, nombre, secciones });
  const hace = (dias: number) => Timestamp.fromDate(new Date(Date.now() - dias * 86400000));

  // Se llega navegando, como desde el paciente, la agenda o el asistente
  async function abrir(url = '/pacientes/pa/consultas/nueva', porTipo: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pacientes/:pacienteId/consultas/nueva', component: NuevaConsulta }], withComponentInputBinding()),
        { provide: ConsultasService, useValue: consultas },
        { provide: CitasService, useValue: citas },
        {
          provide: PlantillasService,
          useValue: {
            plantillas: () => of([...DE_TIPO, propia]),
            porTipo: () => of({ ...Object.fromEntries(DE_TIPO.map((p) => [p.tipoHistoria, p.id])), ...porTipo }),
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    await router.navigateByUrl(url);
    await harness.fixture.whenStable();
    const elemento = harness.routeNativeElement!;
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!.click();
      await harness.fixture.whenStable();
    };
    return { harness, router, navegar, elemento, tocar };
  }

  beforeEach(() => {
    consultas.crear.mockReset().mockResolvedValue('co1');
    consultas.consultas.mockReset().mockReturnValue(of([]));
    citas.vincularConsulta.mockReset().mockResolvedValue(undefined);
  });

  it('abre la consulta directamente: ahora, tipo "Control", sin motivo y con la plantilla del primer tipo de historia', async () => {
    const antes = Date.now();
    const { navegar } = await abrir();
    const [pacienteId, datos] = consultas.crear.mock.calls[0];
    expect(pacienteId).toBe('pa');
    expect(datos).toMatchObject({ tipo: 'Control', tipoHistoria: 'Geriatría (VGI)', plantilla: copia(PLANTILLAS_DE_TIPO['Geriatría (VGI)']), motivo: '' });
    expect(datos.fecha.getTime()).toBeGreaterThanOrEqual(antes);
    // Volver desde la consulta va al paciente, no a esta pantalla
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1'], { replaceUrl: true, state: {} });
  });

  it('usa el tipo de historia de la última consulta que lo tiene y la plantilla elegida para ese tipo', async () => {
    consultas.consultas.mockReturnValue(of([{ id: 'v1', estado: 'cerrada', fecha: hace(3) }, { id: 'c1', estado: 'cerrada', fecha: hace(9), tipoHistoria: 'Emergencia' }]));
    await abrir();
    expect(consultas.crear.mock.calls[0][1]).toMatchObject({ tipoHistoria: 'Emergencia', plantilla: copia(PLANTILLAS_DE_TIPO.Emergencia) });
    consultas.crear.mockClear();
    TestBed.resetTestingModule();
    consultas.consultas.mockReturnValue(of([]));
    await abrir('/pacientes/pa/consultas/nueva', { 'Geriatría (VGI)': 'p1' });
    expect(consultas.crear.mock.calls[0][1].plantilla).toEqual(copia(propia));
  });

  it('desde una cita conserva su fecha y la vincula; desde el asistente, el motivo', async () => {
    await abrir('/pacientes/pa/consultas/nueva?cita=c2&fecha=2026-12-22T11:00');
    expect(consultas.crear.mock.calls[0][1].fecha).toEqual(new Date(2026, 11, 22, 11));
    expect(citas.vincularConsulta).toHaveBeenCalledWith('c2', 'pa', 'co1');
    TestBed.resetTestingModule();
    consultas.crear.mockClear();
    await abrir('/pacientes/pa/consultas/nueva?motivo=Control%20de%20presi%C3%B3n');
    expect(consultas.crear.mock.calls[0][1].motivo).toBe('Control de presión');
  });

  it('si falla el vínculo con la cita, entra igual a la consulta y lo avisa aparte, sin crear otra', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    citas.vincularConsulta.mockRejectedValue(new Error('sin red'));
    const { navegar } = await abrir('/pacientes/pa/consultas/nueva?cita=c2&fecha=2026-12-22T11:00');
    expect(consultas.crear).toHaveBeenCalledTimes(1);
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1'], { replaceUrl: true, state: { aviso: AVISO_SIN_VINCULO } });
  });

  it('un doble toque no crea dos consultas', async () => {
    consultas.consultas.mockReturnValue(of([{ id: 'hoy', estado: 'abierta', fecha: hace(0), tipo: 'Control', motivo: '' }]));
    let crear!: (id: string) => void;
    consultas.crear.mockReturnValue(new Promise((resolve) => (crear = resolve)));
    const { elemento, harness } = await abrir();
    const otra = [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Abrir otra nueva')!;
    otra.click();
    otra.click();
    crear('co1');
    await harness.fixture.whenStable();
    expect(consultas.crear).toHaveBeenCalledTimes(1);
  });

  it('si ya hay una abierta de hoy ofrece continuarla, y también abrir otra', async () => {
    consultas.consultas.mockReturnValue(of([{ id: 'hoy', estado: 'abierta', fecha: hace(0), tipo: 'Control', motivo: 'Mareos' }]));
    const { elemento, tocar, navegar } = await abrir();
    expect(consultas.crear).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Ya hay una consulta abierta de hoy');
    expect(elemento.textContent).toContain('Mareos');
    await tocar('Continuar esa consulta');
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'hoy'], { replaceUrl: true, state: {} });
    await tocar('Abrir otra nueva');
    expect(consultas.crear).toHaveBeenCalledTimes(1);
  });

  it('una abierta de otro día no frena: abre una nueva', async () => {
    consultas.consultas.mockReturnValue(of([{ id: 'vieja', estado: 'abierta', fecha: hace(2), tipo: 'Control', motivo: '' }]));
    await abrir();
    expect(consultas.crear).toHaveBeenCalledTimes(1);
  });

  it('si no se puede abrir, lo dice y "Reintentar" vuelve a probar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    consultas.crear.mockRejectedValueOnce(new Error('sin red'));
    const { elemento, tocar, navegar, harness } = await abrir();
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(elemento.querySelector('[role=alert]')?.textContent).toContain('No se pudo abrir la consulta');
    });
    await tocar('Reintentar');
    expect(consultas.crear).toHaveBeenCalledTimes(2);
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1'], expect.anything());
  });
});

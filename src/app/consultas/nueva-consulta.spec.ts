import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { CitasService } from '../calendario/citas.service';
import { PlantillasService } from '../plantillas/plantillas.service';
import { DE_TIPO, PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { ConsultasService } from './consultas.service';
import { NuevaConsulta } from './nueva-consulta';

describe('NuevaConsulta', () => {
  const propia = { id: 'p1', nombre: 'VGI corta', tipoHistoria: 'Geriatría (VGI)', secciones: [{ titulo: 'Motivo', instruccion: 'Motivo', campos: [] }] };
  const cualquiera = { id: 'p2', nombre: 'Libre', tipoHistoria: null, secciones: [] };
  const consultas = { crear: vi.fn(), consultas: vi.fn() };
  const citas = { vincularConsulta: vi.fn() };

  async function abrir(entradas: Record<string, string> = {}, porTipo: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: consultas },
        { provide: CitasService, useValue: citas },
        {
          provide: PlantillasService,
          useValue: {
            plantillas: () => of([...DE_TIPO, propia, cualquiera]),
            porTipo: () => of({ ...Object.fromEntries(DE_TIPO.map((p) => [p.tipoHistoria, p.id])), ...porTipo }),
          },
        },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NuevaConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    for (const [nombre, valor] of Object.entries(entradas)) fixture.componentRef.setInput(nombre, valor);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const select = (nombre: string) => elemento.querySelector<HTMLSelectElement>(`select[formControlName=${nombre}]`)!;
    const elegir = async (nombre: string, valor: string) => {
      select(nombre).value = valor;
      select(nombre).dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const enviar = async (motivo: string) => {
      const textarea = elemento.querySelector('textarea')!;
      textarea.value = motivo;
      textarea.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await vi.waitFor(() => expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1']));
    };
    return { elemento, select, elegir, enviar };
  }

  beforeEach(() => {
    consultas.crear.mockReset().mockResolvedValue('co1');
    consultas.consultas.mockReset().mockReturnValue(of([]));
    citas.vincularConsulta.mockReset().mockResolvedValue(undefined);
  });

  it('desde una cita toma su fecha, copia la plantilla del tipo y queda vinculada a la cita', async () => {
    const { elemento, enviar } = await abrir({ cita: 'c2', fecha: '2026-12-22T11:00' });
    expect(elemento.querySelector<HTMLInputElement>('input[type=datetime-local]')!.value).toBe('2026-12-22T11:00');
    await enviar('Control de presión');
    const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
    expect(consultas.crear).toHaveBeenCalledWith('pa', {
      fecha: new Date(2026, 11, 22, 11),
      tipo: 'Control',
      tipoHistoria: 'Geriatría (VGI)',
      plantilla: { id: vgi.id, nombre: vgi.nombre, secciones: vgi.secciones },
      motivo: 'Control de presión',
    });
    expect(citas.vincularConsulta).toHaveBeenCalledWith('c2', 'pa', 'co1');
  });

  it('preselecciona el tipo de historia de la última consulta del paciente que lo tiene', async () => {
    consultas.consultas.mockReturnValue(of([{ id: 'v1' }, { id: 'c1', tipoHistoria: 'Emergencia' }, { id: 'c0', tipoHistoria: 'Medicina interna' }]));
    const { select } = await abrir();
    expect(select('tipoHistoria').value).toBe('Emergencia');
    expect(select('plantillaId').value).toBe(PLANTILLAS_DE_TIPO.Emergencia.id);
  });

  it('ofrece las plantillas del tipo y propone la elegida para ese tipo', async () => {
    const { elemento, select, elegir } = await abrir({}, { 'Geriatría (VGI)': 'p1' });
    const opciones = () => [...select('plantillaId').options].map((o) => o.textContent);
    expect(opciones()).toEqual(['VGI - Historia clínica geriátrica', 'VGI corta', 'Libre']);
    expect(select('plantillaId').value).toBe('p1');
    await elegir('tipoHistoria', 'Medicina interna');
    expect(opciones()).toEqual(['Medicina interna (provisoria)', 'Libre']);
    expect(select('plantillaId').value).toBe(PLANTILLAS_DE_TIPO['Medicina interna'].id);
    expect(elemento.textContent).toContain('Tipo de consulta');
  });
});

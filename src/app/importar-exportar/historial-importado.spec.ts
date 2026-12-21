import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlantillasService } from '../plantillas/plantillas.service';
import historial from './ejemplos/historial.md' with { loader: 'text' };
import { HistorialImportado } from './historial-importado';
import { ImportarService } from './importar.service';
import { separarConsultas } from './markdown';

describe('HistorialImportado', () => {
  const { consultas } = separarConsultas(historial);
  const importador = { extraerEventos: vi.fn(), guardarEventos: vi.fn(), proponerPlantilla: vi.fn() };
  const plantillas = { crear: vi.fn() };
  const enalapril = { tipo: 'inicio' as const, farmaco: 'Enalapril', dosis: '10 mg', farmacoAnterior: null, dosisAnterior: null, fecha: '2025-02-10', motivo: null };
  const sin = { medicacion: [], paraclinica: [] };

  async function abrir() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ImportarService, useValue: importador }, { provide: PlantillasService, useValue: plantillas }] });
    const fixture = TestBed.createComponent(HistorialImportado);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaIds', ['c1', 'c2', 'c3']);
    fixture.componentRef.setInput('consultas', consultas);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!.click();
      await fixture.whenStable();
    };
    return { elemento, tocar };
  }

  beforeEach(() => {
    importador.extraerEventos.mockReset().mockResolvedValue([{ medicacion: [enalapril], paraclinica: [] }, sin, sin]);
    importador.guardarEventos.mockReset().mockResolvedValue(undefined);
    importador.proponerPlantilla.mockReset().mockResolvedValue({ nombre: 'Control', tipoHistoria: 'Medicina interna', secciones: [{ titulo: 'Motivo', instruccion: 'Por qué consulta.' }] });
    plantillas.crear.mockReset().mockResolvedValue('pl1');
  });

  it('la medicación y la paraclínica de todas las consultas se revisan y se guardan juntas', async () => {
    const { elemento, tocar } = await abrir();
    await tocar('Buscar medicación y paraclínica');
    expect(importador.extraerEventos).toHaveBeenCalledExactlyOnceWith('pa', consultas);
    expect([...elemento.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Consulta del 10/02/2025']);
    expect(elemento.querySelectorAll('app-revisar-eventos')).toHaveLength(1);
    await tocar('Guardar medicación y paraclínica');
    expect(importador.guardarEventos).toHaveBeenCalledExactlyOnceWith('pa', ['c1', 'c2', 'c3'], [{ medicacion: [enalapril], paraclinica: [] }, sin, sin]);
    expect(elemento.textContent).toContain('Guardadas.');
  });

  it('sin eventos en las consultas, lo dice y no hay nada para guardar', async () => {
    importador.extraerEventos.mockResolvedValue([sin, sin, sin]);
    const { elemento, tocar } = await abrir();
    await tocar('Buscar medicación y paraclínica');
    expect(elemento.textContent).toContain('No se encontró medicación ni paraclínica');
    expect(elemento.textContent).not.toContain('Guardar medicación y paraclínica');
  });

  it('si la médica descarta todo lo propuesto, no hay nada para guardar', async () => {
    const { elemento, tocar } = await abrir();
    await tocar('Buscar medicación y paraclínica');
    await tocar('Descartar');
    expect(elemento.textContent).not.toContain('No se encontró');
    expect([...elemento.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.includes('Guardar medicación'))!.disabled).toBe(true);
  });

  it('la plantilla propuesta se muestra y se crea con sus secciones', async () => {
    const { elemento, tocar } = await abrir();
    await tocar('Proponer una plantilla');
    expect(elemento.textContent).toContain('Motivo');
    await tocar('Crear plantilla');
    expect(plantillas.crear).toHaveBeenCalledExactlyOnceWith({ nombre: 'Control', tipoHistoria: 'Medicina interna', secciones: [{ titulo: 'Motivo', instruccion: 'Por qué consulta.', campos: [] }] });
    expect(elemento.querySelector('a[href="/plantillas/pl1"]')).not.toBeNull();
  });
});

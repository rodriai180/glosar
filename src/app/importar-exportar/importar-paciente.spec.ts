import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlantillasService } from '../plantillas/plantillas.service';
import chatgpt from './ejemplos/chatgpt.md' with { loader: 'text' };
import sinFechas from './ejemplos/sin-fechas.md' with { loader: 'text' };
import { ImportarPaciente } from './importar-paciente';
import { ImportarService } from './importar.service';

describe('ImportarPaciente', () => {
  const importador = { importar: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ImportarService, useValue: importador }, { provide: PlantillasService, useValue: {} }] });
    const fixture = TestBed.createComponent(ImportarPaciente);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const elegir = async (contenido: string) => {
      const input = elemento.querySelector<HTMLInputElement>('input[type=file]')!;
      Object.defineProperty(input, 'files', { value: [new File([contenido], 'paciente.md')], configurable: true });
      input.dispatchEvent(new Event('change'));
      await new Promise((listo) => setTimeout(listo));
      await fixture.whenStable();
    };
    return { elemento, elegir };
  }

  beforeEach(() => {
    importador.importar.mockReset().mockResolvedValue({ pacienteId: 'nuevo', consultaIds: ['c1', 'c2'] });
  });

  it('muestra la vista previa con los datos del archivo e importa al confirmar', async () => {
    const { elemento, elegir } = await abrir();
    await elegir(chatgpt);
    expect(elemento.querySelector('h2')!.textContent).toBe('2 consultas encontradas');
    expect([...elemento.querySelectorAll('.lista strong')].map((e) => e.textContent)).toEqual(['14/01/2025', '02/04/2025']);
    const nombre = elemento.querySelector<HTMLInputElement>('input[formControlName=nombre]')!;
    expect(nombre.value).toBe('Martín Gómez (ficticio)');

    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await vi.waitFor(() => expect(elemento.textContent).toContain('Paciente importado con 2 consultas.'));
    expect(elemento.querySelector('a[href="/pacientes/nuevo"]')!.textContent).toContain('Ir al paciente');
    const [archivo, nombreImportado, documento] = importador.importar.mock.calls[0];
    expect(archivo.consultas.length).toBe(2);
    expect([nombreImportado, documento]).toEqual(['Martín Gómez (ficticio)', '3.987.654-1']);
  });

  it('avisa claramente si el archivo no tiene fechas', async () => {
    const { elemento, elegir } = await abrir();
    await elegir(sinFechas);
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se encontraron fechas de consulta en el archivo');
    expect(elemento.querySelector('form')).toBeNull();
  });
});

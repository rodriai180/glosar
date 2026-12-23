import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NuevoPaciente } from './nuevo-paciente';
import { PacientesService } from './pacientes.service';

describe('NuevoPaciente', () => {
  const pacientes = { crear: vi.fn() };

  // Se llega navegando, como desde el buscador: lo escrito viene en el estado de la navegación
  async function abrir(state: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'pacientes/nuevo', component: NuevoPaciente }]), { provide: PacientesService, useValue: pacientes }],
    });
    const harness = await RouterTestingHarness.create();
    await TestBed.inject(Router).navigateByUrl('/pacientes/nuevo', { state });
    const fixture = harness.fixture;
    await fixture.whenStable();
    const elemento = harness.routeNativeElement!;
    const campo = (nombre: string) => elemento.querySelector<HTMLInputElement>(`input[formControlName=${nombre}]`);
    const escribir = async (nombre: string, valor: string) => {
      campo(nombre)!.value = valor;
      campo(nombre)!.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!.click();
      await fixture.whenStable();
    };
    return { elemento, campo, escribir, tocar };
  }

  beforeEach(() => pacientes.crear.mockReset().mockResolvedValue('p9'));

  it('a la vista solo lo obligatorio; el resto aparece con "Agregar más datos"', async () => {
    const { campo, tocar } = await abrir();
    expect(campo('nombre')).not.toBeNull();
    expect(campo('documento')).not.toBeNull();
    expect(campo('telefono')).toBeNull();
    expect(campo('fechaNacimiento')).toBeNull();
    await tocar('Agregar más datos');
    expect(['fechaNacimiento', 'telefono', 'email', 'direccion'].every((n) => campo(n))).toBe(true);
  });

  it('documento y teléfono abren el teclado numérico', async () => {
    const { campo, tocar } = await abrir();
    expect(campo('documento')!.inputMode).toBe('numeric');
    await tocar('Agregar más datos');
    expect(campo('telefono')!.type).toBe('tel');
  });

  it('llega con lo que se escribió en el buscador', async () => {
    const { campo } = await abrir({ nombre: 'Ana Gómez' });
    expect(campo('nombre')!.value).toBe('Ana Gómez');
    expect(campo('documento')!.value).toBe('');
  });

  it('con Guardar apagado dice qué falta', async () => {
    const { elemento, escribir } = await abrir();
    expect(elemento.querySelector('.falta')!.textContent).toBe('Para guardar, completá el nombre y el documento.');
    await escribir('nombre', 'Ana Gómez');
    expect(elemento.querySelector('.falta')!.textContent).toBe('Para guardar, completá el documento.');
    await escribir('documento', '123');
    expect(elemento.querySelector('.falta')).toBeNull();
  });

  it('al guardar entra directo al paciente', async () => {
    const { escribir, tocar } = await abrir({ documento: '4.567.890' });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await escribir('nombre', ' Ana Gómez ');
    await tocar('Guardar');
    expect(pacientes.crear).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Ana Gómez', documento: '4.567.890', telefono: null }));
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'p9'], { replaceUrl: true });
  });
});

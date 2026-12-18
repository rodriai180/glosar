import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { EditarPlantilla } from './editar-plantilla';
import { PLANTILLA_POR_DEFECTO, PlantillasService } from './plantillas.service';

describe('EditarPlantilla', () => {
  const servicio = {
    plantilla: vi.fn(),
    predeterminada: () => of('por-defecto'),
    crear: vi.fn(),
    actualizar: vi.fn(),
    elegirPredeterminada: vi.fn(),
  };

  async function abrir(plantillaId?: string) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PlantillasService, useValue: servicio }] });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(EditarPlantilla);
    if (plantillaId) fixture.componentRef.setInput('plantillaId', plantillaId);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const botones = () => [...elemento.querySelectorAll('button')].map((b) => b.textContent!.trim());
    return { fixture, elemento, botones, navegar };
  }

  beforeEach(() => {
    servicio.plantilla.mockReset().mockImplementation((id: string) => of(id === 'por-defecto' ? PLANTILLA_POR_DEFECTO : { id, nombre: 'Control', contenido: 'Motivo:' }));
    servicio.crear.mockReset().mockResolvedValue('nueva');
    servicio.elegirPredeterminada.mockReset().mockResolvedValue(undefined);
  });

  it('la de por defecto se ve pero no se edita', async () => {
    const { elemento, botones } = await abrir('por-defecto');
    expect(elemento.querySelector('textarea')!.value).toBe(PLANTILLA_POR_DEFECTO.contenido);
    expect(elemento.querySelector('textarea')!.disabled).toBe(true);
    expect(botones()).toEqual([]);
    expect(elemento.textContent).toContain('Es la plantilla predeterminada.');
  });

  it('una nueva empieza con las secciones de la de por defecto y se guarda', async () => {
    const { fixture, elemento, navegar } = await abrir();
    expect(elemento.querySelector('textarea')!.value).toBe(PLANTILLA_POR_DEFECTO.contenido);
    const nombre = elemento.querySelector('input')!;
    nombre.value = ' Control pediátrico ';
    nombre.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(servicio.crear).toHaveBeenCalledWith({ nombre: 'Control pediátrico', contenido: PLANTILLA_POR_DEFECTO.contenido });
    expect(navegar).toHaveBeenCalledWith('/plantillas');
  });

  it('una propia se puede elegir como predeterminada', async () => {
    const { elemento, botones } = await abrir('p1');
    expect(botones()).toEqual(['Guardar', 'Usar como predeterminada', 'Borrar plantilla']);
    [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes('predeterminada'))!.click();
    expect(servicio.elegirPredeterminada).toHaveBeenCalledWith('p1');
  });
});

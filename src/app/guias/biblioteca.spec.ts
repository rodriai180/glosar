import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Biblioteca } from './biblioteca';
import { GuiasService } from './guias.service';

describe('Biblioteca de guías', () => {
  const guias = { guias: () => of([{ id: 'g1', nombre: 'Caídas', sociedad: 'AGS', anio: 2026, especialidad: 'Geriatría', fragmentos: 4 }]), crear: vi.fn(), borrar: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: GuiasService, useValue: guias }] });
    const fixture = TestBed.createComponent(Biblioteca);
    await fixture.whenStable();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  const completar = (elemento: HTMLElement, selector: string, valor: string) => {
    const campo = elemento.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  };

  beforeEach(() => {
    guias.crear.mockReset().mockResolvedValue('g2');
    guias.borrar.mockReset().mockResolvedValue(undefined);
  });

  it('lista las guías y guarda una nueva con su texto', async () => {
    const { fixture, elemento } = await abrir();
    expect(elemento.querySelector('details')!.open).toBe(false);
    expect(elemento.textContent).toContain('AGS · 2026 · Geriatría');
    completar(elemento, '[formControlName=nombre]', 'Hipertensión');
    completar(elemento, '[formControlName=sociedad]', 'ESC');
    completar(elemento, '[formControlName=anio]', '2024');
    completar(elemento, '[formControlName=especialidad]', 'Cardiología');
    completar(elemento, '[formControlName=texto]', '# Metas\nMenor a 130/80.');
    await fixture.whenStable();
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(guias.crear).toHaveBeenCalledExactlyOnceWith({ nombre: 'Hipertensión', sociedad: 'ESC', anio: 2024, especialidad: 'Cardiología' }, '# Metas\nMenor a 130/80.');
  });

  it('si no cargan, lo dice en lugar de mostrar la lista vacía', async () => {
    vi.spyOn(guias, 'guias').mockReturnValueOnce(throwError(() => new Error('sin red')));
    const { elemento } = await abrir();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudieron cargar las guías.');
    expect(elemento.textContent).not.toContain('Todavía no hay guías');
  });

  it('borrar pide confirmación', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { elemento } = await abrir();
    [...elemento.querySelectorAll('button')].find((b) => b.textContent === 'Borrar')!.click();
    expect(confirmar).toHaveBeenCalledWith('¿Borrar la guía "Caídas"?');
    expect(guias.borrar).toHaveBeenCalledWith('g1');
  });
});

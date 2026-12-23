import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ClaveService } from './clave.service';
import { Configuracion } from './configuracion';

describe('Configuración', () => {
  const sinFrase = signal(true);
  const crearFrase = vi.fn();

  async function mostrar() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ClaveService, useValue: { sinFrase, crearFrase } }],
    });
    const fixture = TestBed.createComponent(Configuracion);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const escribir = (etiqueta: string, valor: string) => {
      const input = [...elemento.querySelectorAll('label')]
        .find((l) => l.textContent!.trim().startsWith(etiqueta))!
        .querySelector('input')!;
      input.value = valor;
      input.dispatchEvent(new Event('input'));
    };
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!.click();
      await fixture.whenStable();
    };
    return { elemento, escribir, tocar };
  }

  beforeEach(() => {
    crearFrase.mockReset();
    sinFrase.set(true);
  });

  it('sin frase avisa que los datos no están protegidos; la frase se valida y después se muestra el código', async () => {
    crearFrase.mockImplementation(async () => {
      sinFrase.set(false);
      return 'ABCD-EFGH-JKMN-PQRS-TVWX';
    });
    const { elemento, escribir, tocar } = await mostrar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    expect(elemento.textContent).toContain('no están protegidos');

    escribir('Frase secreta', 'corta');
    escribir('Repetí la frase', 'corta');
    await tocar('Crear frase');
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('al menos 12 caracteres');
    expect(crearFrase).not.toHaveBeenCalled();

    escribir('Frase secreta', 'una frase bien larga');
    escribir('Repetí la frase', 'una frase bien larga');
    await tocar('Crear frase');
    expect(crearFrase).toHaveBeenCalledWith('una frase bien larga');
    expect(elemento.querySelector('.codigo')!.textContent).toBe('ABCD-EFGH-JKMN-PQRS-TVWX');
    await tocar('Ya lo guardé');
    expect(navegar).toHaveBeenCalledWith('/');
  });

  it('con la frase creada solo lo informa', async () => {
    sinFrase.set(false);
    const { elemento } = await mostrar();
    expect(elemento.textContent).toContain('Ya la creaste. Protege el nombre, el documento y los datos de contacto');
    expect(elemento.querySelector('form')).toBeNull();
  });
});

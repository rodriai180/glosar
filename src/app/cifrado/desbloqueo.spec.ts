import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SesionService } from '../auth/sesion.service';
import { SecretoIncorrecto } from './cifrado';
import { ClaveService } from './clave.service';
import { Desbloqueo } from './desbloqueo';

describe('Desbloqueo', () => {
  const clave = { existe: vi.fn(), crear: vi.fn(), desbloquear: vi.fn(), recuperar: vi.fn() };
  const router = { navigateByUrl: vi.fn() };
  const sesion = { cerrarSesion: vi.fn() };

  async function mostrar(existe: boolean) {
    clave.existe.mockResolvedValue(existe);
    TestBed.configureTestingModule({
      providers: [
        { provide: ClaveService, useValue: clave },
        { provide: Router, useValue: router },
        { provide: SesionService, useValue: sesion },
      ],
    });
    const fixture = TestBed.createComponent(Desbloqueo);
    fixture.componentRef.setInput('volver', '/agenda');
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
      [...elemento.querySelectorAll('button')]
        .find((b) => b.textContent!.trim() === texto)!
        .click();
      await fixture.whenStable();
    };
    return { elemento, escribir, tocar };
  }

  beforeEach(() => {
    for (const espia of [...Object.values(clave), router.navigateByUrl, sesion.cerrarSesion]) espia.mockReset();
  });

  it('la primera vez pide crear la frase: al menos 12 caracteres y repetida igual; después muestra el código', async () => {
    clave.crear.mockResolvedValue('ABCD-EFGH-JKMN-PQRS-TVWX');
    const { elemento, escribir, tocar } = await mostrar(false);
    expect(elemento.querySelector('h1')!.textContent).toBe('Creá tu frase secreta');

    escribir('Frase secreta', 'corta');
    escribir('Repetí la frase', 'corta');
    await tocar('Crear frase');
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('al menos 12 caracteres');

    escribir('Frase secreta', 'una frase bien larga');
    escribir('Repetí la frase', 'una frase distinta');
    await tocar('Crear frase');
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('no coinciden');
    expect(clave.crear).not.toHaveBeenCalled();

    escribir('Repetí la frase', 'una frase bien larga');
    await tocar('Crear frase');
    expect(clave.crear).toHaveBeenCalledWith('una frase bien larga');
    expect(elemento.querySelector('.codigo')!.textContent).toBe('ABCD-EFGH-JKMN-PQRS-TVWX');
    await tocar('Ya lo guardé');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/agenda');
  });

  it('con la frase ya creada pide desbloquear; si la frase no es correcta lo dice claro', async () => {
    clave.desbloquear
      .mockRejectedValueOnce(new SecretoIncorrecto())
      .mockResolvedValueOnce(undefined);
    const { elemento, escribir, tocar } = await mostrar(true);
    expect(elemento.querySelector('h1')!.textContent).toBe('Desbloquear');

    escribir('Frase secreta', 'equivocada');
    await tocar('Desbloquear');
    expect(elemento.querySelector('[role=alert]')!.textContent).toBe('La frase no es correcta.');
    expect(router.navigateByUrl).not.toHaveBeenCalled();

    escribir('Frase secreta', 'la correcta');
    await tocar('Desbloquear');
    expect(clave.desbloquear).toHaveBeenLastCalledWith('la correcta');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/agenda');
  });

  it('si no puede leer la clave (sin señal) lo dice y "Reintentar" sigue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    clave.existe.mockRejectedValueOnce(new Error('offline'));
    const { elemento, tocar } = await mostrar(true);
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo abrir Glosar.');
    await tocar('Reintentar');
    expect(elemento.querySelector('input')).not.toBeNull();
  });

  it('con el código de recuperación se elige una frase nueva y se muestra el código nuevo', async () => {
    clave.recuperar
      .mockRejectedValueOnce(new SecretoIncorrecto())
      .mockResolvedValueOnce('NUEV-OCOD-IGO0-0000-0001');
    const { elemento, escribir, tocar } = await mostrar(true);
    await tocar('Olvidé mi frase');
    expect(elemento.querySelector('h1')!.textContent).toBe('Recuperar con el código');

    escribir('Código de recuperación', 'ABCD');
    escribir('Frase nueva', 'una frase nueva larga');
    escribir('Repetí la frase nueva', 'una frase nueva larga');
    await tocar('Recuperar');
    expect(elemento.querySelector('[role=alert]')!.textContent).toBe('El código no es correcto.');

    await tocar('Recuperar');
    expect(clave.recuperar).toHaveBeenLastCalledWith('ABCD', 'una frase nueva larga');
    expect(elemento.querySelector('.codigo')!.textContent).toBe('NUEV-OCOD-IGO0-0000-0001');
  });

  it('sin la frase se puede cerrar la sesión (por ejemplo, para entrar con otra cuenta)', async () => {
    const { tocar } = await mostrar(true);
    await tocar('Cerrar sesión');
    expect(sesion.cerrarSesion).toHaveBeenCalledOnce();
  });
});

import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { MENSAJE_SALIR_GRABANDO, sinGrabacionEnCurso } from './salir-grabando';

describe('sinGrabacionEnCurso', () => {
  const salir = (grabando: boolean) =>
    sinGrabacionEnCurso({ grabando: () => grabando }, {} as ActivatedRouteSnapshot, {} as RouterStateSnapshot, {} as RouterStateSnapshot);

  afterEach(() => vi.restoreAllMocks());

  it('sin grabación sale sin preguntar', () => {
    const confirmar = vi.spyOn(window, 'confirm');
    expect(salir(false)).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('grabando avisa que se pierde la grabación y sale solo si la médica acepta', () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(salir(true)).toBe(false);
    expect(confirmar).toHaveBeenCalledWith(MENSAJE_SALIR_GRABANDO);
    confirmar.mockReturnValue(true);
    expect(salir(true)).toBe(true);
  });
});

import { TestBed } from '@angular/core/testing';
import { SinConexion } from './sin-conexion';

describe('SinConexion', () => {
  afterEach(() => window.dispatchEvent(new Event('online')));

  it('avisa solo mientras no hay conexión', async () => {
    const fixture = TestBed.createComponent(SinConexion);
    await fixture.whenStable();
    const texto = async (evento: string) => {
      window.dispatchEvent(new Event(evento));
      await fixture.whenStable();
      return (fixture.nativeElement as HTMLElement).textContent!.trim();
    };
    expect(await texto('online')).toBe('');
    expect(await texto('offline')).toBe('Sin conexión. Dejá la app abierta.');
    expect(await texto('online')).toBe('');
  });
});

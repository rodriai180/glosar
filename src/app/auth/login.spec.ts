import { TestBed } from '@angular/core/testing';
import { Login } from './login';
import { SesionService } from './sesion.service';

describe('Login', () => {
  const iniciarSesion = vi.fn();

  function crear() {
    TestBed.configureTestingModule({ providers: [{ provide: SesionService, useValue: { iniciarSesion } }] });
    const fixture = TestBed.createComponent(Login);
    const elemento = fixture.nativeElement as HTMLElement;
    return { fixture, elemento, boton: elemento.querySelector('button')! };
  }

  // Con llaves: si beforeEach devuelve una función, Vitest la ejecuta como limpieza al final del test
  beforeEach(() => {
    iniciarSesion.mockReset();
  });

  it('ingresa con Google al tocar el botón', async () => {
    iniciarSesion.mockResolvedValue(undefined);
    const { fixture, elemento, boton } = crear();
    boton.click();
    await fixture.whenStable();
    expect(iniciarSesion).toHaveBeenCalledOnce();
    expect(elemento.querySelector('[role=alert]')).toBeNull();
  });

  it('muestra un mensaje si el login falla', async () => {
    iniciarSesion.mockRejectedValue({ code: 'auth/network-request-failed' });
    const { fixture, elemento, boton } = crear();
    boton.click();
    await fixture.whenStable();
    expect(elemento.querySelector('[role=alert]')?.textContent).toContain('No se pudo iniciar sesión');
    expect(boton.disabled).toBe(false);
  });

  it('no muestra error si la médica cierra la ventana de Google', async () => {
    iniciarSesion.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    const { fixture, elemento, boton } = crear();
    boton.click();
    await fixture.whenStable();
    expect(elemento.querySelector('[role=alert]')).toBeNull();
  });
});

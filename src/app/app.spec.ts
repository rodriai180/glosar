import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { SesionService } from './auth/sesion.service';

describe('App', () => {
  const cerrarSesion = vi.fn();

  function crear(usuario: unknown) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SesionService, useValue: { usuario: signal(usuario), cerrarSesion } }],
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('sin sesión no muestra el encabezado', () => {
    expect(crear(null).querySelector('header')).toBeNull();
  });

  it('con sesión muestra el enlace al inicio y cierra la sesión', () => {
    const elemento = crear({ displayName: 'Dra. Prueba' });
    expect(elemento.querySelector('header a')?.getAttribute('href')).toBe('/');
    elemento.querySelector('button')!.click();
    expect(cerrarSesion).toHaveBeenCalledOnce();
  });
});

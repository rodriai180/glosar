import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { App } from './app';
import { SesionService } from './auth/sesion.service';
import { UsoIaService } from './ia/uso-ia.service';

describe('App', () => {
  const cerrarSesion = vi.fn();

  function crear(usuario: unknown, habilitado = false) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SesionService, useValue: { usuario: signal(usuario), habilitado: signal(habilitado), cerrarSesion } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(23) } },
      ],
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

  it('el uso de IA se muestra solo a médicos habilitados', () => {
    expect(crear({ displayName: 'Sin acceso' }).querySelector('app-indicador-uso')).toBeNull();
    TestBed.resetTestingModule();
    expect(crear({ displayName: 'Dra. Prueba' }, true).querySelector('app-indicador-uso')?.textContent?.trim()).toBe('IA hoy: 23 de 500');
  });
});

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SesionService } from './sesion.service';
import { SinAcceso } from './sin-acceso';

describe('SinAcceso', () => {
  it('con una cuenta no habilitada, "Entrar con otra cuenta" cierra la sesión', async () => {
    const sesion = { usuario: signal({}), cerrarSesion: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: SesionService, useValue: sesion }] });
    const fixture = TestBed.createComponent(SinAcceso);
    await fixture.whenStable();
    const boton = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(boton.textContent).toBe('Entrar con otra cuenta');
    boton.click();
    expect(sesion.cerrarSesion).toHaveBeenCalledOnce();
  });
});

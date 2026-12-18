import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { of } from 'rxjs';
import { conSesion, sinSesion } from './guards';
import { SesionService } from './sesion.service';

function ejecutar(guard: typeof conSesion, usuario: unknown, habilitado = true) {
  TestBed.configureTestingModule({
    providers: [{ provide: SesionService, useValue: { usuario$: of(usuario), estaHabilitado: async () => habilitado } }],
  });
  return TestBed.runInInjectionContext(() => guard({} as never, {} as never)) as Promise<boolean | UrlTree>;
}

function url(resultado: boolean | UrlTree) {
  return TestBed.inject(Router).serializeUrl(resultado as UrlTree);
}

describe('Guards de sesión', () => {
  it('sin sesión, las rutas protegidas llevan al login', async () => {
    expect(url(await ejecutar(conSesion, null))).toBe('/login');
  });

  it('con sesión de una médica habilitada, las rutas protegidas se permiten', async () => {
    expect(await ejecutar(conSesion, { uid: 'medica' })).toBe(true);
  });

  it('con sesión de una cuenta no habilitada, las rutas protegidas llevan a "Sin acceso"', async () => {
    expect(url(await ejecutar(conSesion, { uid: 'intrusa' }, false))).toBe('/sin-acceso');
  });

  it('sin sesión, el login se permite', async () => {
    expect(await ejecutar(sinSesion, null)).toBe(true);
  });

  it('con sesión, el login lleva al inicio', async () => {
    expect(url(await ejecutar(sinSesion, { uid: 'medica' }))).toBe('/');
  });
});

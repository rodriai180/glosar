import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { conSesion, sinSesion } from './guards';
import { SesionService } from './sesion.service';

function ejecutar(guard: typeof conSesion, usuario: unknown) {
  TestBed.configureTestingModule({ providers: [{ provide: SesionService, useValue: { usuario$: of(usuario) } }] });
  const resultado = TestBed.runInInjectionContext(() => guard({} as never, {} as never)) as Observable<boolean | UrlTree>;
  return firstValueFrom(resultado);
}

function url(resultado: boolean | UrlTree) {
  return TestBed.inject(Router).serializeUrl(resultado as UrlTree);
}

describe('Guards de sesión', () => {
  it('sin sesión, las rutas protegidas llevan al login', async () => {
    expect(url(await ejecutar(conSesion, null))).toBe('/login');
  });

  it('con sesión, las rutas protegidas se permiten', async () => {
    expect(await ejecutar(conSesion, { uid: 'medica' })).toBe(true);
  });

  it('sin sesión, el login se permite', async () => {
    expect(await ejecutar(sinSesion, null)).toBe(true);
  });

  it('con sesión, el login lleva al inicio', async () => {
    expect(url(await ejecutar(sinSesion, { uid: 'medica' }))).toBe('/');
  });
});

import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { of } from 'rxjs';
import { ClaveService } from '../cifrado/clave.service';
import { conClave, conSesion, sinSesion } from './guards';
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

  function conClaveCon(clave: unknown, sinFrase: boolean) {
    TestBed.configureTestingModule({
      providers: [{ provide: ClaveService, useValue: { clave: () => clave, abrirSinFrase: async () => sinFrase } }],
    });
    return TestBed.runInInjectionContext(() => conClave({} as never, { url: '/agenda' } as never)) as Promise<boolean | UrlTree>;
  }

  it('sin la clave de datos desbloqueada, lleva a desbloquear y después vuelve a donde iba', async () => {
    expect(url(await conClaveCon(null, false))).toBe('/desbloquear?volver=%2Fagenda');
  });

  it('si la médica todavía no creó su frase, la app se abre sola', async () => {
    expect(await conClaveCon(null, true)).toBe(true);
  });

  it('con la clave desbloqueada, se permite', async () => {
    expect(await conClaveCon({}, false)).toBe(true);
  });
});

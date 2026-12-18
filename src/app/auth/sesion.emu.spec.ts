import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { firstValueFrom } from 'rxjs';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar } from '../testing/emuladores';
import { conSesion } from './guards';
import { SesionService } from './sesion.service';

const { auth, providers, iniciarSesion } = emuladores('sesion-emu');

describe('Sesión contra los emuladores', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await entornoDePrueba();
    await habilitar(env, 'medica@glosar.test');
  });

  afterAll(async () => {
    await env.clearFirestore();
    await env.cleanup();
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', children: [] },
          { path: '', children: [] },
        ]),
        providers,
      ],
    });
  });

  afterEach(async () => {
    await auth.signOut();
    await borrarCuentas();
  });

  function guard() {
    return TestBed.runInInjectionContext(() => conSesion({} as never, {} as never)) as Promise<boolean | UrlTree>;
  }

  const url = (resultado: boolean | UrlTree) => TestBed.inject(Router).serializeUrl(resultado as UrlTree);

  it('sin sesión el guard lleva al login', async () => {
    expect(url(await guard())).toBe('/login');
  });

  it('una médica habilitada inicia sesión y el guard la deja pasar', async () => {
    await iniciarSesion('medica@glosar.test');
    expect((await firstValueFrom(TestBed.inject(SesionService).usuario$))?.email).toBe('medica@glosar.test');
    expect(await guard()).toBe(true);
  });

  it('una cuenta de Google no habilitada va a "Sin acceso"', async () => {
    await iniciarSesion('intrusa@gmail.com');
    expect(url(await guard())).toBe('/sin-acceso');
  });

  it('cerrar sesión borra el usuario y vuelve al login', async () => {
    await iniciarSesion('medica@glosar.test');
    const sesion = TestBed.inject(SesionService);
    await sesion.cerrarSesion();
    expect(await firstValueFrom(sesion.usuario$)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});

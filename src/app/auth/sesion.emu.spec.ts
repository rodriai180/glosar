import { TestBed } from '@angular/core/testing';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { Auth, connectAuthEmulator, getAuth, GoogleAuthProvider, provideAuth, signInWithCredential } from '@angular/fire/auth';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { conSesion } from './guards';
import { SesionService } from './sesion.service';

const projectId = 'demo-glosar';

// El emulador de Auth acepta un id token de Google sin firmar
const credencialGoogle = GoogleAuthProvider.credential(
  JSON.stringify({ sub: 'google-medica', email: 'medica@glosar.test', name: 'Dra. Prueba', email_verified: true }),
);

describe('Sesión contra el emulador de Auth', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', children: [] },
          { path: '', children: [] },
        ]),
        provideFirebaseApp(() => initializeApp({ projectId, apiKey: 'demo', authDomain: `${projectId}.firebaseapp.com` })),
        provideAuth(() => {
          const auth = getAuth();
          if (!auth.emulatorConfig) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
          return auth;
        }),
      ],
    });
  });

  afterEach(async () => {
    await TestBed.inject(Auth).signOut();
    await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });
  });

  function guard() {
    const resultado = TestBed.runInInjectionContext(() => conSesion({} as never, {} as never));
    return firstValueFrom(resultado as Observable<boolean | UrlTree>);
  }

  it('sin sesión el guard lleva al login', async () => {
    const resultado = await guard();
    expect(TestBed.inject(Router).serializeUrl(resultado as UrlTree)).toBe('/login');
  });

  it('con una cuenta de Google la sesión queda iniciada y el guard la deja pasar', async () => {
    await signInWithCredential(TestBed.inject(Auth), credencialGoogle);
    const sesion = TestBed.inject(SesionService);
    expect((await firstValueFrom(sesion.usuario$))?.email).toBe('medica@glosar.test');
    expect(await guard()).toBe(true);
  });

  it('cerrar sesión borra el usuario y vuelve al login', async () => {
    await signInWithCredential(TestBed.inject(Auth), credencialGoogle);
    const sesion = TestBed.inject(SesionService);
    const router = TestBed.inject(Router);
    await sesion.cerrarSesion();
    expect(await firstValueFrom(sesion.usuario$)).toBeNull();
    expect(router.url).toBe('/login');
  });
});

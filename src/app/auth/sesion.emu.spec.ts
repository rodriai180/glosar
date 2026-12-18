import { TestBed } from '@angular/core/testing';
import { provideFirebaseApp } from '@angular/fire/app';
import { provideAuth } from '@angular/fire/auth';
import { provideFirestore } from '@angular/fire/firestore';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getFirestore, setDoc } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { conSesion } from './guards';
import { SesionService } from './sesion.service';

const projectId = 'demo-glosar';

// Una sola app para todo el archivo: los emuladores se conectan una vez por instancia
const app = initializeApp({ projectId, apiKey: 'demo', authDomain: `${projectId}.firebaseapp.com` }, 'sesion-emu');
const auth = getAuth(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
const firestore = getFirestore(app);
connectFirestoreEmulator(firestore, '127.0.0.1', 8080);

// El emulador de Auth acepta un id token de Google sin firmar
function credencialGoogle(email: string) {
  return GoogleAuthProvider.credential(JSON.stringify({ sub: `google-${email}`, email, name: 'Dra. Prueba', email_verified: true }));
}

describe('Sesión contra los emuladores', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8080 } });
    await env.withSecurityRulesDisabled((contexto) =>
      setDoc(doc(contexto.firestore(), 'medicos/medica@glosar.test'), { nombre: 'Dra. Prueba', email: 'medica@glosar.test', plantillaPredeterminadaId: null }),
    );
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
        provideFirebaseApp(() => app),
        provideAuth(() => auth),
        provideFirestore(() => firestore),
      ],
    });
  });

  afterEach(async () => {
    await auth.signOut();
    await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/accounts`, { method: 'DELETE' });
  });

  function guard() {
    return TestBed.runInInjectionContext(() => conSesion({} as never, {} as never)) as Promise<boolean | UrlTree>;
  }

  const url = (resultado: boolean | UrlTree) => TestBed.inject(Router).serializeUrl(resultado as UrlTree);

  it('sin sesión el guard lleva al login', async () => {
    expect(url(await guard())).toBe('/login');
  });

  it('una médica habilitada inicia sesión y el guard la deja pasar', async () => {
    await signInWithCredential(auth, credencialGoogle('medica@glosar.test'));
    expect((await firstValueFrom(TestBed.inject(SesionService).usuario$))?.email).toBe('medica@glosar.test');
    expect(await guard()).toBe(true);
  });

  it('una cuenta de Google no habilitada va a "Sin acceso"', async () => {
    await signInWithCredential(auth, credencialGoogle('intrusa@gmail.com'));
    expect(url(await guard())).toBe('/sin-acceso');
  });

  it('cerrar sesión borra el usuario y vuelve al login', async () => {
    await signInWithCredential(auth, credencialGoogle('medica@glosar.test'));
    const sesion = TestBed.inject(SesionService);
    await sesion.cerrarSesion();
    expect(await firstValueFrom(sesion.usuario$)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});

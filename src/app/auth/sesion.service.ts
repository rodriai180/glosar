import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, GoogleAuthProvider, signInWithPopup, signOut, user, User } from '@angular/fire/auth';
import { from, of, switchMap } from 'rxjs';
import { doc, Firestore, getDoc } from '@angular/fire/firestore';
import { Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly router = inject(Router);
  private readonly injector = inject(EnvironmentInjector);

  readonly usuario$ = user(this.auth);
  readonly usuario = toSignal(this.usuario$);
  // Lo que se muestra solo a médicos habilitados (las reglas les niegan todo a los demás)
  readonly habilitado = toSignal(this.usuario$.pipe(switchMap((usuario) => (usuario ? from(this.estaHabilitado(usuario)) : of(false)))));

  // @angular/fire espera las llamadas dentro de un contexto de inyección
  private enContexto<T>(fn: () => T) {
    return runInInjectionContext(this.injector, fn);
  }

  async iniciarSesion() {
    await this.enContexto(() => signInWithPopup(this.auth, new GoogleAuthProvider()));
    await this.router.navigateByUrl('/');
  }

  async cerrarSesion() {
    await this.enContexto(() => signOut(this.auth));
    await this.router.navigateByUrl('/login');
  }

  // Habilitado = tiene documento en medicos/{email} (docs/MODELO_DATOS.md)
  async estaHabilitado(usuario: User) {
    const medico = await this.enContexto(() => getDoc(doc(this.firestore, 'medicos', usuario.email!)));
    return medico.exists();
  }
}

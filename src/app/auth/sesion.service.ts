import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, GoogleAuthProvider, signInWithPopup, signOut, user, User } from '@angular/fire/auth';
import { doc, Firestore, getDoc } from '@angular/fire/firestore';
import { Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly router = inject(Router);

  readonly usuario$ = user(this.auth);
  readonly usuario = toSignal(this.usuario$);

  async iniciarSesion() {
    await signInWithPopup(this.auth, new GoogleAuthProvider());
    await this.router.navigateByUrl('/');
  }

  async cerrarSesion() {
    await signOut(this.auth);
    await this.router.navigateByUrl('/login');
  }

  // Habilitado = tiene documento en medicos/{email} (docs/MODELO_DATOS.md)
  async estaHabilitado(usuario: User) {
    return (await getDoc(doc(this.firestore, 'medicos', usuario.email!))).exists();
  }
}

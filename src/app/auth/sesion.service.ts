import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, GoogleAuthProvider, signInWithPopup, signOut, user, User } from '@angular/fire/auth';
import { doc, docData, Firestore, getDoc } from '@angular/fire/firestore';
import { from, map, Observable, of, switchMap } from 'rxjs';
import { Router } from '@angular/router';
import { ClaveService } from '../cifrado/clave.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Medico } from '../shared/modelo';

@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly router = inject(Router);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly clave = inject(ClaveService);

  readonly usuario$ = user(this.auth);
  readonly usuario = toSignal(this.usuario$);
  // Lo que se muestra solo a médicos habilitados (las reglas les niegan todo a los demás)
  readonly habilitado = toSignal(this.usuario$.pipe(switchMap((usuario) => (usuario ? from(this.estaHabilitado(usuario)) : of(false)))));

  async iniciarSesion() {
    await enContexto(this.injector, () => signInWithPopup(this.auth, new GoogleAuthProvider()));
    await this.router.navigateByUrl('/');
  }

  async cerrarSesion() {
    this.clave.olvidar();
    await enContexto(this.injector, () => signOut(this.auth));
    await this.router.navigateByUrl('/login');
  }

  // Habilitado = tiene documento en medicos/{email} (docs/MODELO_DATOS.md)
  async estaHabilitado(usuario: User) {
    const medico = await enContexto(this.injector, () => getDoc(this.medico(usuario.email!)));
    return medico.exists();
  }

  private medico(email = this.auth.currentUser!.email!) {
    return doc(this.firestore, 'medicos', email);
  }

  // Id de la plantilla predeterminada para informes nuevos que eligió el médico; null si no eligió ninguna (la de por defecto)
  plantillaPredeterminadaId() {
    return enContexto(this.injector, () => docData(this.medico()) as Observable<Medico | undefined>).pipe(
      map((medico) => medico?.plantillaPredeterminadaId ?? null),
    );
  }

  // entidadId es el id de plantilla tal como lo ve la médica (puede ser la de por defecto), para el registro de accesos
  async elegirPlantillaPredeterminada(valor: string | null, entidadId: string) {
    const medico = enContexto(this.injector, () => this.medico());
    await this.registro.guardar((lote) => lote.update(medico, { plantillaPredeterminadaId: valor }), 'editar', 'plantilla', entidadId, null);
  }
}

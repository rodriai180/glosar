import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, GoogleAuthProvider, signInWithPopup, signOut, user, User } from '@angular/fire/auth';
import { doc, docData, FieldPath, Firestore, getDoc } from '@angular/fire/firestore';
import { defer, map, Observable, of, retry, switchMap } from 'rxjs';
import { Router } from '@angular/router';
import { ClaveService } from '../cifrado/clave.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Medico, TipoHistoria } from '../shared/modelo';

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
  // Lo que se muestra solo a médicos habilitados (las reglas les niegan todo a los demás). Sin señal se vuelve a probar
  readonly habilitado = toSignal(this.usuario$.pipe(switchMap((usuario) => (usuario ? defer(() => this.estaHabilitado(usuario)).pipe(retry({ delay: 3000 })) : of(false)))));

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

  // Plantilla que se propone al abrir una consulta de cada tipo de historia; si falta un tipo, la del código
  plantillasPorTipo() {
    return enContexto(this.injector, () => docData(this.medico()) as Observable<Medico | undefined>).pipe(map((medico) => medico?.plantillasPorTipo ?? {}));
  }

  // Los nombres de los tipos tienen espacios y paréntesis: se usa FieldPath en lugar de "plantillasPorTipo.tipo"
  async elegirPlantillaParaTipo(tipo: TipoHistoria, plantillaId: string) {
    const medico = enContexto(this.injector, () => this.medico());
    await this.registro.guardar((lote) => lote.update(medico, new FieldPath('plantillasPorTipo', tipo), plantillaId), 'editar', 'plantilla', plantillaId, null);
  }
}

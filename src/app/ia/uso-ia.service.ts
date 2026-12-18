import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { doc, docData, Firestore, increment, setDoc } from '@angular/fire/firestore';
import { distinctUntilChanged, map, Observable, switchMap, timer } from 'rxjs';
import { UsoIa } from '../shared/modelo';
import { fechaPacifico } from './uso-ia';

// Contador de llamadas a la IA por médico y día: usoIa/{uid}_{fecha}
@Injectable({ providedIn: 'root' })
export class UsoIaService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);

  // @angular/fire espera las llamadas dentro de un contexto de inyección
  private enContexto<T>(fn: () => T) {
    return runInInjectionContext(this.injector, fn);
  }

  private documento(fecha: string) {
    return doc(this.firestore, 'usoIa', `${this.auth.currentUser!.uid}_${fecha}`);
  }

  // Llamadas de hoy; revisa la fecha cada minuto para pasar al día nuevo sin recargar
  llamadasHoy() {
    return timer(0, 60_000).pipe(
      map(() => fechaPacifico()),
      distinctUntilChanged(),
      switchMap((fecha) => this.enContexto(() => docData(this.documento(fecha)) as Observable<UsoIa | undefined>)),
      map((uso) => uso?.llamadas ?? 0),
    );
  }

  // Crea el documento del día en 1 o le suma 1 (las reglas solo permiten eso)
  async registrar() {
    const fecha = fechaPacifico();
    await this.enContexto(() =>
      setDoc(this.documento(fecha), { ownerId: this.auth.currentUser!.uid, fecha, llamadas: increment(1) }, { merge: true }),
    );
  }
}

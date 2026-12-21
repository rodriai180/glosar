import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { doc, docData, Firestore, increment, setDoc } from '@angular/fire/firestore';
import { distinctUntilChanged, map, Observable, switchMap, timer } from 'rxjs';
import { enContexto } from '../shared/contexto';
import { UsoIa } from '../shared/modelo';
import { fechaPacifico } from './uso-ia';

// Contador de llamadas a la IA por médico y día: usoIa/{uid}_{fecha}
@Injectable({ providedIn: 'root' })
export class UsoIaService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);

  private documento(fecha: string) {
    return doc(this.firestore, 'usoIa', `${this.auth.currentUser!.uid}_${fecha}`);
  }

  // Llamadas de hoy; revisa la fecha cada minuto para pasar al día nuevo sin recargar
  llamadasHoy() {
    return timer(0, 60_000).pipe(
      map(() => fechaPacifico()),
      distinctUntilChanged(),
      switchMap((fecha) => enContexto(this.injector, () => docData(this.documento(fecha)) as Observable<UsoIa | undefined>)),
      map((uso) => uso?.llamadas ?? 0),
    );
  }

  // Crea el documento del día en 1 o le suma 1 (las reglas solo permiten eso)
  async registrar() {
    const fecha = fechaPacifico();
    await enContexto(this.injector, () =>
      setDoc(this.documento(fecha), { ownerId: this.auth.currentUser!.uid, fecha, llamadas: increment(1) }, { merge: true }),
    );
  }
}

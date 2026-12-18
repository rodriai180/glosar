import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  addDoc,
  collection,
  collectionData,
  doc,
  Firestore,
  limit,
  orderBy,
  query,
  QueryConstraint,
  serverTimestamp,
  where,
  writeBatch,
  WriteBatch,
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { ConId, EntradaRegistro } from '../shared/modelo';

export type Accion = EntradaRegistro['accion'];
export type Entidad = EntradaRegistro['entidad'];

export const MAX_ENTRADAS = 200;

// Registro de accesos: quién vio o cambió qué y cuándo. Solo altas; las reglas no dejan editarlo ni borrarlo
@Injectable({ providedIn: 'root' })
export class RegistroService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);

  // @angular/fire espera las llamadas dentro de un contexto de inyección
  private enContexto<T>(fn: () => T) {
    return runInInjectionContext(this.injector, fn);
  }

  private entrada(accion: Accion, entidad: Entidad, entidadId: string, pacienteId: string | null) {
    const uid = this.auth.currentUser!.uid;
    return { ownerId: uid, usuarioId: uid, accion, entidad, entidadId, pacienteId, fecha: serverTimestamp() };
  }

  // Para lo que no cambia nada, como abrir un paciente
  async registrar(accion: Accion, entidad: Entidad, entidadId: string, pacienteId: string | null) {
    await this.enContexto(() => addDoc(collection(this.firestore, 'registro'), this.entrada(accion, entidad, entidadId, pacienteId)));
  }

  // Guarda los cambios y su entrada del registro en una sola escritura: o quedan los dos o ninguno
  async guardar(cambios: (lote: WriteBatch) => void, accion: Accion, entidad: Entidad, entidadId: string, pacienteId: string | null) {
    await this.enContexto(() => {
      const lote = writeBatch(this.firestore);
      cambios(lote);
      lote.set(doc(collection(this.firestore, 'registro')), this.entrada(accion, entidad, entidadId, pacienteId));
      return lote.commit();
    });
  }

  // Más recientes primero; de todos los pacientes o de uno
  entradas(pacienteId: string | null) {
    const filtros: QueryConstraint[] = [where('ownerId', '==', this.auth.currentUser!.uid)];
    if (pacienteId) filtros.push(where('pacienteId', '==', pacienteId));
    return this.enContexto(
      () =>
        collectionData(query(collection(this.firestore, 'registro'), ...filtros, orderBy('fecha', 'desc'), limit(MAX_ENTRADAS)), {
          idField: 'id',
        }) as Observable<ConId<EntradaRegistro>[]>,
    );
  }
}

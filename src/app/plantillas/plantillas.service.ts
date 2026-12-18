import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  addDoc,
  collection,
  collectionData,
  deleteDoc,
  doc,
  docData,
  Firestore,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import { map, Observable, of } from 'rxjs';
import { ConId, Medico, Plantilla } from '../shared/modelo';

export type DatosPlantilla = Pick<Plantilla, 'nombre' | 'contenido'>;
export type PlantillaInforme = DatosPlantilla & { id: string };

// Vive en el código, no en Firestore, así siempre está disponible y nadie la edita
export const PLANTILLA_POR_DEFECTO: PlantillaInforme = {
  id: 'por-defecto',
  nombre: 'Plantilla por defecto',
  contenido: `Motivo de consulta:
Enfermedad actual:
Antecedentes relevantes:
Examen físico:
Estudios:
Impresión de la médica:
Indicaciones:
Seguimiento:`,
};

@Injectable({ providedIn: 'root' })
export class PlantillasService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);

  // @angular/fire espera las llamadas dentro de un contexto de inyección
  private enContexto<T>(fn: () => T) {
    return runInInjectionContext(this.injector, fn);
  }

  private medico() {
    return doc(this.firestore, 'medicos', this.auth.currentUser!.email!);
  }

  // La de por defecto primero y después las propias, por nombre
  plantillas() {
    return this.enContexto(
      () =>
        collectionData(query(collection(this.firestore, 'plantillas'), where('ownerId', '==', this.auth.currentUser!.uid), orderBy('nombre')), {
          idField: 'id',
        }) as Observable<ConId<Plantilla>[]>,
    ).pipe(map((propias): PlantillaInforme[] => [PLANTILLA_POR_DEFECTO, ...propias]));
  }

  plantilla(id: string): Observable<PlantillaInforme | undefined> {
    if (id === PLANTILLA_POR_DEFECTO.id) return of(PLANTILLA_POR_DEFECTO);
    return this.enContexto(() => docData(doc(this.firestore, 'plantillas', id), { idField: 'id' }) as Observable<ConId<Plantilla> | undefined>);
  }

  async crear(datos: DatosPlantilla) {
    const ref = await this.enContexto(() =>
      addDoc(collection(this.firestore, 'plantillas'), { ...datos, ownerId: this.auth.currentUser!.uid, creado: serverTimestamp() }),
    );
    return ref.id;
  }

  async actualizar(id: string, datos: DatosPlantilla) {
    await this.enContexto(() => updateDoc(doc(this.firestore, 'plantillas', id), { ...datos }));
  }

  async borrar(id: string) {
    await this.enContexto(() => deleteDoc(doc(this.firestore, 'plantillas', id)));
  }

  // Id de la plantilla para los informes nuevos; en Firestore null significa la de por defecto
  predeterminada() {
    return this.enContexto(() => docData(this.medico()) as Observable<Medico | undefined>).pipe(
      map((medico) => medico?.plantillaPredeterminadaId ?? PLANTILLA_POR_DEFECTO.id),
    );
  }

  async elegirPredeterminada(id: string) {
    await this.enContexto(() => updateDoc(this.medico(), { plantillaPredeterminadaId: id === PLANTILLA_POR_DEFECTO.id ? null : id }));
  }
}

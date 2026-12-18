import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  collection,
  collectionData,
  doc,
  docData,
  Firestore,
  orderBy,
  query,
  serverTimestamp,
  where,
} from '@angular/fire/firestore';
import { map, Observable, of } from 'rxjs';
import { RegistroService } from '../registro/registro.service';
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
  private readonly registro = inject(RegistroService);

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
    const ref = this.enContexto(() => doc(collection(this.firestore, 'plantillas')));
    const plantilla = { ...datos, ownerId: this.auth.currentUser!.uid, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, plantilla), 'crear', 'plantilla', ref.id, null);
    return ref.id;
  }

  async actualizar(id: string, datos: DatosPlantilla) {
    const ref = this.enContexto(() => doc(this.firestore, 'plantillas', id));
    await this.registro.guardar((lote) => lote.update(ref, { ...datos }), 'editar', 'plantilla', id, null);
  }

  async borrar(id: string) {
    const ref = this.enContexto(() => doc(this.firestore, 'plantillas', id));
    await this.registro.guardar((lote) => lote.delete(ref), 'borrar', 'plantilla', id, null);
  }

  // Id de la plantilla para los informes nuevos; en Firestore null significa la de por defecto
  predeterminada() {
    return this.enContexto(() => docData(this.medico()) as Observable<Medico | undefined>).pipe(
      map((medico) => medico?.plantillaPredeterminadaId ?? PLANTILLA_POR_DEFECTO.id),
    );
  }

  async elegirPredeterminada(id: string) {
    const medico = this.enContexto(() => this.medico());
    const cambio = { plantillaPredeterminadaId: id === PLANTILLA_POR_DEFECTO.id ? null : id };
    await this.registro.guardar((lote) => lote.update(medico, cambio), 'editar', 'plantilla', id, null);
  }
}

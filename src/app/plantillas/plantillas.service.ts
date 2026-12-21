import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collection, collectionData, doc, docData, Firestore, orderBy, query, serverTimestamp, where } from '@angular/fire/firestore';
import { map, Observable, of } from 'rxjs';
import { SesionService } from '../auth/sesion.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { ConId, Plantilla } from '../shared/modelo';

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
  private readonly sesion = inject(SesionService);

  // La de por defecto primero y después las propias, por nombre
  plantillas() {
    return enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'plantillas'), where('ownerId', '==', this.auth.currentUser!.uid), orderBy('nombre')), {
          idField: 'id',
        }) as Observable<ConId<Plantilla>[]>,
    ).pipe(map((propias): PlantillaInforme[] => [PLANTILLA_POR_DEFECTO, ...propias]));
  }

  plantilla(id: string): Observable<PlantillaInforme | undefined> {
    if (id === PLANTILLA_POR_DEFECTO.id) return of(PLANTILLA_POR_DEFECTO);
    return enContexto(
      this.injector,
      () => docData(doc(this.firestore, 'plantillas', id), { idField: 'id' }) as Observable<ConId<Plantilla> | undefined>,
    );
  }

  async crear(datos: DatosPlantilla) {
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'plantillas')));
    const plantilla = { ...datos, ownerId: this.auth.currentUser!.uid, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, plantilla), 'crear', 'plantilla', ref.id, null);
    return ref.id;
  }

  async actualizar(id: string, datos: DatosPlantilla) {
    const ref = enContexto(this.injector, () => doc(this.firestore, 'plantillas', id));
    await this.registro.guardar((lote) => lote.update(ref, { ...datos }), 'editar', 'plantilla', id, null);
  }

  async borrar(id: string) {
    const ref = enContexto(this.injector, () => doc(this.firestore, 'plantillas', id));
    await this.registro.guardar((lote) => lote.delete(ref), 'borrar', 'plantilla', id, null);
  }

  // Id de la plantilla para los informes nuevos; en Firestore null significa la de por defecto
  predeterminada() {
    return this.sesion.plantillaPredeterminadaId().pipe(map((id) => id ?? PLANTILLA_POR_DEFECTO.id));
  }

  async elegirPredeterminada(id: string) {
    await this.sesion.elegirPlantillaPredeterminada(id === PLANTILLA_POR_DEFECTO.id ? null : id, id);
  }
}

import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collection, collectionData, deleteField, doc, docData, Firestore, orderBy, query, serverTimestamp, where } from '@angular/fire/firestore';
import { map, Observable, of } from 'rxjs';
import { SesionService } from '../auth/sesion.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { ConId, Plantilla, TipoHistoria } from '../shared/modelo';
import { DE_TIPO, PlantillaInforme } from './tipos';

export type DatosPlantilla = Omit<PlantillaInforme, 'id'>;

// Las plantillas de texto de la v1 se abren como una sección; al guardarlas pasan a secciones
export function adaptar({ id, nombre, tipoHistoria, secciones, contenido }: ConId<Plantilla>): PlantillaInforme {
  return { id, nombre, tipoHistoria: tipoHistoria ?? null, secciones: secciones ?? [{ titulo: 'Informe', instruccion: contenido ?? '', campos: [] }] };
}

export const esDeTipo = (id: string) => DE_TIPO.some((plantilla) => plantilla.id === id);

@Injectable({ providedIn: 'root' })
export class PlantillasService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly sesion = inject(SesionService);

  // Las de los tipos de historia primero y después las propias, por nombre
  plantillas() {
    return enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'plantillas'), where('ownerId', '==', this.auth.currentUser!.uid), orderBy('nombre')), {
          idField: 'id',
        }) as Observable<ConId<Plantilla>[]>,
    ).pipe(map((propias): PlantillaInforme[] => [...DE_TIPO, ...propias.map(adaptar)]));
  }

  plantilla(id: string): Observable<PlantillaInforme | undefined> {
    const deTipo = DE_TIPO.find((plantilla) => plantilla.id === id);
    if (deTipo) return of(deTipo);
    return enContexto(this.injector, () => docData(doc(this.firestore, 'plantillas', id), { idField: 'id' }) as Observable<ConId<Plantilla> | undefined>).pipe(
      map((plantilla) => plantilla && adaptar(plantilla)),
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
    await this.registro.guardar((lote) => lote.update(ref, { ...datos, contenido: deleteField() }), 'editar', 'plantilla', id, null);
  }

  async borrar(id: string) {
    const ref = enContexto(this.injector, () => doc(this.firestore, 'plantillas', id));
    await this.registro.guardar((lote) => lote.delete(ref), 'borrar', 'plantilla', id, null);
  }

  // Id de la plantilla que se propone para cada tipo de historia (la elegida, o la del código)
  porTipo() {
    return this.sesion.plantillasPorTipo().pipe(
      map((elegidas) => Object.fromEntries(DE_TIPO.map(({ id, tipoHistoria }) => [tipoHistoria, elegidas[tipoHistoria!] ?? id])) as Record<TipoHistoria, string>),
    );
  }

  elegirParaTipo(tipo: TipoHistoria, id: string) {
    return this.sesion.elegirPlantillaParaTipo(tipo, id);
  }
}


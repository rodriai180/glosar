import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Bytes, collection, collectionData, doc, Firestore, getDocs, orderBy, query, serverTimestamp } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { cifrar, descifrar } from '../cifrado/cifrado';
import { ClaveService } from '../cifrado/clave.service';
import { ParaclinicaConfirmada } from '../evolucion/eventos';
import { EvolucionService } from '../evolucion/evolucion.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Adjunto, ConId, TrozoAdjunto } from '../shared/modelo';
import { MENSAJE_GRANDE, partir, TAMANO_MAXIMO, unir } from './trozos';

export interface DatosAdjunto {
  archivo: Blob;
  tipo: Adjunto['tipo'];
  titulo: string;
  fechaEstudio: string | null;
}

// Fotos (ya tapadas y reducidas) y PDF de estudios (parte 27). El contenido va cifrado con la clave de la médica,
// en trozos; los metadatos (título sin datos identificables, fecha) van en claro para ordenar la lista
@Injectable({ providedIn: 'root' })
export class AdjuntosService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly clave = inject(ClaveService);
  private readonly evolucion = inject(EvolucionService);

  private adjuntosDe(pacienteId: string) {
    return collection(this.firestore, 'pacientes', pacienteId, 'adjuntos');
  }

  adjuntos(pacienteId: string) {
    return enContexto(
      this.injector,
      () => collectionData(query(this.adjuntosDe(pacienteId), orderBy('creado')), { idField: 'id' }) as Observable<ConId<Adjunto>[]>,
    );
  }

  // Los metadatos, los trozos y los resultados confirmados van en un solo lote
  async guardar(pacienteId: string, consultaId: string, { archivo, tipo, titulo, fechaEstudio }: DatosAdjunto, resultados: ParaclinicaConfirmada[]) {
    if (archivo.size > TAMANO_MAXIMO) throw new Error(MENSAJE_GRANDE);
    const clave = this.clave.usar();
    const trozos = await Promise.all(partir(new Uint8Array(await archivo.arrayBuffer())).map((trozo) => cifrar(clave, trozo)));
    const ref = enContexto(this.injector, () => doc(this.adjuntosDe(pacienteId)));
    const adjunto = { consultaId, tipo, mime: archivo.type, tamano: archivo.size, trozos: trozos.length, titulo, fechaEstudio, creado: serverTimestamp() };
    await this.registro.guardar(
      (lote) =>
        enContexto(this.injector, () => {
          lote.set(ref, adjunto);
          trozos.forEach((trozo, indice) => lote.set(doc(ref, 'trozos', String(indice)), { datos: Bytes.fromUint8Array(trozo) }));
          this.evolucion.agregarResultados(lote, pacienteId, consultaId, resultados, ref.id);
        }),
      'crear',
      'adjunto',
      ref.id,
      pacienteId,
    );
    return ref.id;
  }

  // El archivo descifrado, para verlo
  async archivo(pacienteId: string, adjunto: ConId<Adjunto>) {
    const clave = this.clave.usar();
    const guardados = await enContexto(this.injector, () => getDocs(collection(this.adjuntosDe(pacienteId), adjunto.id, 'trozos')));
    const ordenados = guardados.docs.sort((a, b) => Number(a.id) - Number(b.id)).map((d) => (d.data() as TrozoAdjunto).datos.toUint8Array());
    const datos = unir(await Promise.all(ordenados.map((trozo) => descifrar(clave, trozo))));
    return new Blob([datos as BlobPart], { type: adjunto.mime });
  }
}

import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collection, collectionData, doc, Firestore, getDocs, orderBy, query, serverTimestamp, where } from '@angular/fire/firestore';
import { firstValueFrom, Observable } from 'rxjs';
import { IaService } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { ConId, FragmentoGuia, Guia } from '../shared/modelo';
import { Seudonimos } from '../shared/seudonimos';
import {
  ESQUEMA_RESPUESTA,
  ESQUEMA_SUGERENCIAS,
  fragmentar,
  fragmentosParaPregunta,
  GuiaConFragmentos,
  MAX_FRAGMENTOS_GUIA,
  MENSAJE_GUIA_LARGA,
  pedidoDeSugerencias,
  pedidoSegunGuias,
  respuestaConCitas,
  RespuestaGuias,
  SIN_INFORMACION,
  Sugerencia,
  sugerenciasConCitas,
} from './guias';

export type DatosGuia = Pick<Guia, 'nombre' | 'sociedad' | 'anio' | 'especialidad'>;

// Guías clínicas de la médica (parte 29): la guía y sus fragmentos se escriben y se borran en un solo lote.
// La IA responde y sugiere solo con los fragmentos elegidos en el cliente; sin fragmentos sobre el tema no se la llama
@Injectable({ providedIn: 'root' })
export class GuiasService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly ia = inject(IaService);
  // Los fragmentos no cambian (se crean y se borran con su guía): se leen una vez por guía
  private readonly leidos = new Map<string, FragmentoGuia[]>();

  // Las más recientes primero
  guias() {
    return enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'guias'), where('ownerId', '==', this.auth.currentUser!.uid), orderBy('anio', 'desc')), {
          idField: 'id',
        }) as Observable<ConId<Guia>[]>,
    );
  }

  // Todas con sus fragmentos, para elegir en el cliente los que responden una pregunta
  async conFragmentos(): Promise<GuiaConFragmentos[]> {
    const guias = await firstValueFrom(this.guias());
    return Promise.all(guias.map(async (guia) => ({ guia, fragmentos: await this.fragmentos(guia.id) })));
  }

  private async fragmentos(guiaId: string) {
    if (!this.leidos.has(guiaId)) {
      const leidos = await enContexto(this.injector, () => getDocs(query(collection(this.firestore, 'guias', guiaId, 'fragmentos'), orderBy('orden'))));
      this.leidos.set(guiaId, leidos.docs.map((f) => f.data() as FragmentoGuia));
    }
    return this.leidos.get(guiaId)!;
  }

  async responder(pregunta: string, seudonimos: Seudonimos) {
    const fragmentos = fragmentosParaPregunta(await this.conFragmentos(), pregunta);
    if (!fragmentos.length) return SIN_INFORMACION;
    return respuestaConCitas(await this.ia.extraer<RespuestaGuias>(pedidoSegunGuias(pregunta, fragmentos), ESQUEMA_RESPUESTA, seudonimos), fragmentos);
  }

  // consulta: el motivo y las notas de la consulta, en texto
  async sugerir(consulta: string, seudonimos: Seudonimos): Promise<Sugerencia[]> {
    const fragmentos = fragmentosParaPregunta(await this.conFragmentos(), consulta);
    if (!fragmentos.length) return [];
    const { sugerencias } = await this.ia.extraer<{ sugerencias: { texto: string; fragmento: number }[] }>(
      pedidoDeSugerencias(consulta, fragmentos),
      ESQUEMA_SUGERENCIAS,
      seudonimos,
    );
    return sugerenciasConCitas(sugerencias, fragmentos);
  }

  async crear(datos: DatosGuia, texto: string) {
    const fragmentos = fragmentar(texto);
    if (fragmentos.length > MAX_FRAGMENTOS_GUIA) throw new Error(MENSAJE_GUIA_LARGA);
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'guias')));
    const guia = { ...datos, ownerId: this.auth.currentUser!.uid, fragmentos: fragmentos.length, creado: serverTimestamp() };
    await this.registro.guardar(
      (lote) =>
        enContexto(this.injector, () => {
          lote.set(ref, guia);
          fragmentos.forEach((fragmento) => lote.set(doc(ref, 'fragmentos', String(fragmento.orden)), fragmento));
        }),
      'crear',
      'guia',
      ref.id,
      null,
    );
    return ref.id;
  }

  async borrar(id: string) {
    const ref = enContexto(this.injector, () => doc(this.firestore, 'guias', id));
    const fragmentos = await enContexto(this.injector, () => getDocs(collection(ref, 'fragmentos')));
    await this.registro.guardar(
      (lote) => {
        fragmentos.docs.forEach((fragmento) => lote.delete(fragmento.ref));
        lote.delete(ref);
      },
      'borrar',
      'guia',
      id,
      null,
    );
    this.leidos.delete(id);
  }
}

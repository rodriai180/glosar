import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import {
  addDoc,
  collection,
  collectionData,
  doc,
  docData,
  Firestore,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { ConId, Consulta, MensajeConsulta, TipoConsulta } from '../shared/modelo';

export interface DatosConsulta {
  fecha: Date;
  tipo: TipoConsulta;
  motivo: string;
}

@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);

  // @angular/fire espera las llamadas dentro de un contexto de inyección
  private enContexto<T>(fn: () => T) {
    return runInInjectionContext(this.injector, fn);
  }

  private consultasDe(pacienteId: string) {
    return collection(this.firestore, 'pacientes', pacienteId, 'consultas');
  }

  private mensajesDe(pacienteId: string, consultaId: string) {
    return collection(this.firestore, 'pacientes', pacienteId, 'consultas', consultaId, 'mensajes');
  }

  // Más recientes primero
  consultas(pacienteId: string) {
    return this.enContexto(
      () => collectionData(query(this.consultasDe(pacienteId), orderBy('fecha', 'desc')), { idField: 'id' }) as Observable<ConId<Consulta>[]>,
    );
  }

  consulta(pacienteId: string, consultaId: string) {
    return this.enContexto(
      () => docData(doc(this.consultasDe(pacienteId), consultaId), { idField: 'id' }) as Observable<ConId<Consulta> | undefined>,
    );
  }

  async crear(pacienteId: string, datos: DatosConsulta) {
    const ref = await this.enContexto(() =>
      addDoc(this.consultasDe(pacienteId), {
        ...datos,
        fecha: Timestamp.fromDate(datos.fecha),
        estado: 'abierta',
        cerrada: null,
        informe: null,
        creado: serverTimestamp(),
      }),
    );
    return ref.id;
  }

  // El informe se agrega en la parte 12
  async cerrar(pacienteId: string, consultaId: string) {
    await this.enContexto(() => updateDoc(doc(this.consultasDe(pacienteId), consultaId), { estado: 'cerrada', cerrada: serverTimestamp() }));
  }

  mensajes(pacienteId: string, consultaId: string) {
    return this.enContexto(
      () =>
        collectionData(query(this.mensajesDe(pacienteId, consultaId), orderBy('creado')), {
          idField: 'id',
        }) as Observable<ConId<MensajeConsulta>[]>,
    );
  }

  // En una consulta cerrada solo se agregan notas posteriores. De una nota de voz se guarda solo el texto
  async enviarMensaje(pacienteId: string, consultaId: string, texto: string, posterior: boolean, origen: MensajeConsulta['origen'] = 'texto') {
    await this.enContexto(() =>
      addDoc(this.mensajesDe(pacienteId, consultaId), { autor: 'medica', origen, texto, posterior, creado: serverTimestamp() }),
    );
  }
}

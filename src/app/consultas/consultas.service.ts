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
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { RegistroService } from '../registro/registro.service';
import { ConId, Consulta, Informe, MensajeConsulta, TipoConsulta } from '../shared/modelo';

export type DatosInforme = Omit<Informe, 'confirmado'>;

export interface DatosConsulta {
  fecha: Date;
  tipo: TipoConsulta;
  motivo: string;
}

@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);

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
    const ref = this.enContexto(() => doc(this.consultasDe(pacienteId)));
    const consulta = { ...datos, fecha: Timestamp.fromDate(datos.fecha), estado: 'abierta', cerrada: null, informe: null, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, consulta), 'crear', 'consulta', ref.id, pacienteId);
    return ref.id;
  }

  // Solo se llama cuando la médica confirma el informe: se guarda junto con el cierre, en una sola escritura
  async cerrar(pacienteId: string, consultaId: string, informe: DatosInforme) {
    const ref = this.enContexto(() => doc(this.consultasDe(pacienteId), consultaId));
    const cierre = { estado: 'cerrada', cerrada: serverTimestamp(), informe: { ...informe, confirmado: serverTimestamp() } };
    await this.registro.guardar((lote) => lote.update(ref, cierre), 'cerrar', 'consulta', consultaId, pacienteId);
  }

  // Consulta ya cerrada, traída de un archivo: el texto importado queda como informe. Se registra la importación entera, no cada consulta
  async importar(pacienteId: string, datos: { fecha: Date; motivo: string; texto: string }) {
    const fecha = Timestamp.fromDate(datos.fecha);
    await this.enContexto(() =>
      addDoc(this.consultasDe(pacienteId), {
        fecha,
        tipo: 'Otra',
        motivo: datos.motivo,
        estado: 'cerrada',
        cerrada: fecha,
        informe: { texto: datos.texto || datos.motivo, plantillaId: null, plantillaNombre: 'Importado', confirmado: serverTimestamp() },
        creado: serverTimestamp(),
      }),
    );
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
    const ref = this.enContexto(() => doc(this.mensajesDe(pacienteId, consultaId)));
    const mensaje = { autor: 'medica', origen, texto, posterior, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, mensaje), 'editar', 'consulta', consultaId, pacienteId);
  }
}

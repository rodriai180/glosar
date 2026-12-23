import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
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
import { combineLatest, firstValueFrom, map, Observable } from 'rxjs';
import { EventosConfirmados, SIN_EVENTOS } from '../evolucion/eventos';
import { EvolucionService } from '../evolucion/evolucion.service';
import { ConsultaImportada } from '../importar-exportar/markdown';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { ConId, Consulta, InformeSeccion, MensajeConsulta, PlantillaCopia, TipoConsulta, TipoHistoria } from '../shared/modelo';
import { Seudonimos } from '../shared/seudonimos';

export interface DatosInforme {
  secciones: InformeSeccion[];
  plantillaId: string | null;
  plantillaNombre: string;
}

// La plantilla se copia al abrir: editarla después no cambia una consulta en curso
export interface DatosConsulta {
  fecha: Date;
  tipo: TipoConsulta;
  tipoHistoria: TipoHistoria;
  plantilla: PlantillaCopia;
  motivo: string;
}

// El texto clínico (motivo, notas, informe) se guarda seudonimizado y se lee con los datos reales del paciente (parte 23)
function mostrarConsulta<T extends Consulta>(consulta: T, seudonimos: Seudonimos): T {
  return { ...consulta, motivo: seudonimos.mostrar(consulta.motivo), informe: consulta.informe && seudonimos.mostrarTodo(consulta.informe) };
}

@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly pacientes = inject(PacientesService);
  private readonly evolucion = inject(EvolucionService);

  private seudonimos(pacienteId: string) {
    return firstValueFrom(this.pacientes.seudonimos(pacienteId));
  }

  private consultasDe(pacienteId: string) {
    return collection(this.firestore, 'pacientes', pacienteId, 'consultas');
  }

  private mensajesDe(pacienteId: string, consultaId: string) {
    return collection(this.firestore, 'pacientes', pacienteId, 'consultas', consultaId, 'mensajes');
  }

  // Más recientes primero
  consultas(pacienteId: string) {
    const guardadas = enContexto(
      this.injector,
      () => collectionData(query(this.consultasDe(pacienteId), orderBy('fecha', 'desc')), { idField: 'id' }) as Observable<ConId<Consulta>[]>,
    );
    return combineLatest([guardadas, this.pacientes.seudonimos(pacienteId)]).pipe(
      map(([lista, seudonimos]) => lista.map((consulta) => mostrarConsulta(consulta, seudonimos))),
    );
  }

  consulta(pacienteId: string, consultaId: string) {
    const guardada = enContexto(
      this.injector,
      () => docData(doc(this.consultasDe(pacienteId), consultaId), { idField: 'id' }) as Observable<ConId<Consulta> | undefined>,
    );
    return combineLatest([guardada, this.pacientes.seudonimos(pacienteId)]).pipe(
      map(([consulta, seudonimos]) => consulta && mostrarConsulta(consulta, seudonimos)),
    );
  }

  async crear(pacienteId: string, datos: DatosConsulta) {
    const seudonimos = await this.seudonimos(pacienteId);
    const ref = enContexto(this.injector, () => doc(this.consultasDe(pacienteId)));
    const consulta = { ...datos, motivo: seudonimos.ocultar(datos.motivo), fecha: Timestamp.fromDate(datos.fecha), estado: 'abierta', cerrada: null, informe: null, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, consulta), 'crear', 'consulta', ref.id, pacienteId);
    return ref.id;
  }

  // "Cambiar datos" de una consulta abierta (las reglas no dejan cambiar una cerrada, R3)
  async cambiarDatos(pacienteId: string, consultaId: string, datos: DatosConsulta) {
    const seudonimos = await this.seudonimos(pacienteId);
    const ref = enContexto(this.injector, () => doc(this.consultasDe(pacienteId), consultaId));
    const cambio = { ...datos, motivo: seudonimos.ocultar(datos.motivo), fecha: Timestamp.fromDate(datos.fecha) };
    await this.registro.guardar((lote) => lote.update(ref, cambio), 'editar', 'consulta', consultaId, pacienteId);
  }

  // Solo se llama cuando la médica confirma el informe: se guarda junto con el cierre, en una sola escritura,
  // con la medicación y la paraclínica que aceptó (la entrada del registro es la del cierre)
  async cerrar(pacienteId: string, consultaId: string, informe: DatosInforme, eventos: EventosConfirmados = SIN_EVENTOS) {
    const seudonimos = await this.seudonimos(pacienteId);
    const ref = enContexto(this.injector, () => doc(this.consultasDe(pacienteId), consultaId));
    const cierre = { estado: 'cerrada', cerrada: serverTimestamp(), informe: { ...informe, secciones: seudonimos.ocultarTodo(informe.secciones), confirmado: serverTimestamp() } };
    await this.registro.guardar(
      (lote) => {
        lote.update(ref, cierre);
        this.evolucion.agregar(lote, pacienteId, consultaId, eventos, seudonimos);
      },
      'cerrar',
      'consulta',
      consultaId,
      pacienteId,
    );
  }

  // Consulta ya cerrada, traída de un archivo: el texto importado queda como informe. Se registra la importación entera, no cada consulta
  async importar(pacienteId: string, datos: ConsultaImportada) {
    const fecha = Timestamp.fromDate(datos.fecha);
    const seudonimos = await this.seudonimos(pacienteId);
    const ref = await enContexto(this.injector, () =>
      addDoc(this.consultasDe(pacienteId), {
        fecha,
        tipo: 'Otra',
        motivo: seudonimos.ocultar(datos.motivo),
        estado: 'cerrada',
        cerrada: fecha,
        informe: { texto: seudonimos.ocultar(datos.texto || datos.motivo), plantillaId: null, plantillaNombre: 'Importado', confirmado: serverTimestamp() },
        creado: serverTimestamp(),
      }),
    );
    return ref.id;
  }

  // Secciones de la plantilla ya cubiertas en la consulta abierta (parte 26)
  async marcarSecciones(pacienteId: string, consultaId: string, titulos: string[], cubiertas = true) {
    const ref = enContexto(this.injector, () => doc(this.consultasDe(pacienteId), consultaId));
    const cambio = { seccionesCubiertas: cubiertas ? arrayUnion(...titulos) : arrayRemove(...titulos) };
    await this.registro.guardar((lote) => lote.update(ref, cambio), 'editar', 'consulta', consultaId, pacienteId);
  }

  // Un mensaje recién guardado puede llegar sin la hora del servidor (Firestore resuelve el guardado antes de
  // actualizar los listeners abiertos): 'estimate' pone la hora local hasta que llega la del servidor
  mensajes(pacienteId: string, consultaId: string) {
    const guardados = enContexto(
      this.injector,
      () =>
        collectionData(query(this.mensajesDe(pacienteId, consultaId), orderBy('creado')), {
          idField: 'id',
          serverTimestamps: 'estimate',
        }) as Observable<ConId<MensajeConsulta>[]>,
    );
    return combineLatest([guardados, this.pacientes.seudonimos(pacienteId)]).pipe(
      map(([lista, seudonimos]) => lista.map((mensaje) => ({ ...mensaje, texto: seudonimos.mostrar(mensaje.texto) }))),
    );
  }

  // En una consulta cerrada solo se agregan notas posteriores. De una nota de voz se guarda solo el texto
  async enviarMensaje(pacienteId: string, consultaId: string, texto: string, posterior: boolean, origen: MensajeConsulta['origen'] = 'texto') {
    const seudonimos = await this.seudonimos(pacienteId);
    const ref = enContexto(this.injector, () => doc(this.mensajesDe(pacienteId, consultaId)));
    const mensaje = { autor: 'medica', origen, texto: seudonimos.ocultar(texto), posterior, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, mensaje), 'editar', 'consulta', consultaId, pacienteId);
  }
}

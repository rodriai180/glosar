import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { collection, collectionData, doc, Firestore, orderBy, query, serverTimestamp, WriteBatch } from '@angular/fire/firestore';
import { combineLatest, map, Observable } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Anulacion, ConId, MovimientoMedicacion, ResultadoParaclinica } from '../shared/modelo';
import { Seudonimos } from '../shared/seudonimos';
import { EventosConfirmados, ParaclinicaConfirmada } from './eventos';
import { conAnulados } from './evolucion';

type Coleccion = 'medicacion' | 'paraclinica';

// Medicación y paraclínica confirmadas de un paciente. Lo confirmado no se edita: un error de carga se anula,
// y el registro anulado queda en el historial (docs/MODELO_DATOS.md)
@Injectable({ providedIn: 'root' })
export class EvolucionService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly pacientes = inject(PacientesService);

  private coleccion(pacienteId: string, nombre: Coleccion) {
    return collection(this.firestore, 'pacientes', pacienteId, nombre);
  }

  // Las anulaciones no tienen fecha: se lee en el orden de carga y se ordena por fecha en el cliente
  private registros<T extends { tipo: string }>(pacienteId: string, nombre: Coleccion) {
    return enContexto(
      this.injector,
      () => collectionData(query(this.coleccion(pacienteId, nombre), orderBy('creado')), { idField: 'id' }) as Observable<ConId<T | Anulacion>[]>,
    ).pipe(map((lista) => conAnulados<T>(lista)));
  }

  // El motivo se guarda seudonimizado (parte 23)
  medicacion(pacienteId: string) {
    return combineLatest([this.registros<MovimientoMedicacion>(pacienteId, 'medicacion'), this.pacientes.seudonimos(pacienteId)]).pipe(
      map(([lista, seudonimos]) => lista.map((m) => ({ ...m, motivo: m.motivo && seudonimos.mostrar(m.motivo) }))),
    );
  }

  paraclinica(pacienteId: string) {
    return this.registros<ResultadoParaclinica>(pacienteId, 'paraclinica');
  }

  // Los eventos aceptados por la médica van en el mismo lote que el cierre de la consulta
  agregar(lote: WriteBatch, pacienteId: string, consultaId: string, { medicacion, paraclinica }: EventosConfirmados, seudonimos: Seudonimos) {
    enContexto(this.injector, () => {
      for (const m of medicacion) {
        lote.set(doc(this.coleccion(pacienteId, 'medicacion')), { ...m, motivo: m.motivo && seudonimos.ocultar(m.motivo), consultaId, creado: serverTimestamp() });
      }
    });
    this.agregarResultados(lote, pacienteId, consultaId, paraclinica, null);
  }

  // Resultados confirmados, del informe o de un adjunto (parte 27), en el lote de quien los guarda
  agregarResultados(lote: WriteBatch, pacienteId: string, consultaId: string, resultados: ParaclinicaConfirmada[], adjuntoId: string | null) {
    enContexto(this.injector, () => {
      for (const r of resultados) {
        lote.set(doc(this.coleccion(pacienteId, 'paraclinica')), { tipo: 'resultado', ...r, consultaId, adjuntoId, creado: serverTimestamp() });
      }
    });
  }

  async anular(pacienteId: string, nombre: Coleccion, registro: { id: string; consultaId: string }) {
    const ref = enContexto(this.injector, () => doc(this.coleccion(pacienteId, nombre)));
    const anulacion = { tipo: 'anulacion', anulaId: registro.id, consultaId: registro.consultaId, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, anulacion), 'crear', nombre, ref.id, pacienteId);
  }
}

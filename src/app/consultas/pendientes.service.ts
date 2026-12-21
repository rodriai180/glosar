import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { collection, collectionData, doc, Firestore, orderBy, query, serverTimestamp } from '@angular/fire/firestore';
import { combineLatest, firstValueFrom, map, Observable } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Autor, ConId, Pendiente } from '../shared/modelo';

// Preguntas o tareas para la próxima consulta del paciente (parte 26). Las crea la médica o la IA a partir del dictado;
// se marcan hechas o descartadas en una consulta, y no se borran. El texto se guarda seudonimizado (parte 23)
@Injectable({ providedIn: 'root' })
export class PendientesService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly pacientes = inject(PacientesService);

  private pendientesDe(pacienteId: string) {
    return collection(this.firestore, 'pacientes', pacienteId, 'pendientes');
  }

  // Todos los del paciente, en el orden en que se crearon; los abiertos se filtran en el cliente
  pendientes(pacienteId: string) {
    const guardados = enContexto(
      this.injector,
      () => collectionData(query(this.pendientesDe(pacienteId), orderBy('creado')), { idField: 'id' }) as Observable<ConId<Pendiente>[]>,
    );
    return combineLatest([guardados, this.pacientes.seudonimos(pacienteId)]).pipe(
      map(([lista, seudonimos]) => lista.map((pendiente) => ({ ...pendiente, texto: seudonimos.mostrar(pendiente.texto) }))),
    );
  }

  async crear(pacienteId: string, consultaOrigenId: string, texto: string, autor: Autor) {
    const seudonimos = await firstValueFrom(this.pacientes.seudonimos(pacienteId));
    const ref = enContexto(this.injector, () => doc(this.pendientesDe(pacienteId)));
    const pendiente = { texto: seudonimos.ocultar(texto), autor, consultaOrigenId, estado: 'pendiente', consultaCierreId: null, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, pendiente), 'crear', 'pendiente', ref.id, pacienteId);
  }

  async cerrar(pacienteId: string, pendienteId: string, estado: 'hecho' | 'descartado', consultaId: string) {
    const ref = enContexto(this.injector, () => doc(this.pendientesDe(pacienteId), pendienteId));
    await this.registro.guardar((lote) => lote.update(ref, { estado, consultaCierreId: consultaId }), 'editar', 'pendiente', pendienteId, pacienteId);
  }
}

import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collection, collectionData, doc, docData, Firestore, orderBy, query, serverTimestamp, where } from '@angular/fire/firestore';
import { Observable } from 'rxjs';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Autor, ConId, MensajePaciente, Paciente } from '../shared/modelo';

export type DatosPaciente = Pick<Paciente, 'nombre' | 'documento' | 'fechaNacimiento' | 'telefono'>;

@Injectable({ providedIn: 'root' })
export class PacientesService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);

  pacientes() {
    return enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'pacientes'), where('ownerId', '==', this.auth.currentUser!.uid), orderBy('nombre')), {
          idField: 'id',
        }) as Observable<ConId<Paciente>[]>,
    );
  }

  paciente(id: string) {
    return enContexto(
      this.injector,
      () => docData(doc(this.firestore, 'pacientes', id), { idField: 'id' }) as Observable<ConId<Paciente> | undefined>,
    );
  }

  async crear(datos: DatosPaciente) {
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'pacientes')));
    const paciente = { ...datos, ownerId: this.auth.currentUser!.uid, creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, paciente), 'crear', 'paciente', ref.id, ref.id);
    return ref.id;
  }

  mensajes(pacienteId: string) {
    return enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'pacientes', pacienteId, 'mensajes'), orderBy('creado')), {
          idField: 'id',
        }) as Observable<ConId<MensajePaciente>[]>,
    );
  }

  async enviarMensaje(pacienteId: string, texto: string, autor: Autor = 'medica') {
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'pacientes', pacienteId, 'mensajes')));
    await this.registro.guardar((lote) => lote.set(ref, { autor, texto, creado: serverTimestamp() }), 'editar', 'paciente', pacienteId, pacienteId);
  }
}

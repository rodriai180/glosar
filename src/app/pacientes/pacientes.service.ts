import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Bytes, collection, collectionData, doc, docData, Firestore, orderBy, query, serverTimestamp, where } from '@angular/fire/firestore';
import { map, Observable, of, switchMap } from 'rxjs';
import { cifrarJson, descifrarJson } from '../cifrado/cifrado';
import { ClaveService } from '../cifrado/clave.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Autor, ConId, DatosPaciente, MensajePaciente, Paciente, PacienteGuardado } from '../shared/modelo';

const alfabetico = (a: Paciente, b: Paciente) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });

// Lo que identifica al paciente se cifra al guardar y se descifra al leer, con la clave de la médica (cifrado/).
// Por eso el orden alfabético y la búsqueda se hacen en el cliente

@Injectable({ providedIn: 'root' })
export class PacientesService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly clave = inject(ClaveService);

  private async descifrar({ datos, ...resto }: ConId<PacienteGuardado>): Promise<ConId<Paciente>> {
    return { ...resto, ...(await descifrarJson<DatosPaciente>(this.clave.usar(), datos.toUint8Array())) };
  }

  pacientes() {
    const guardados = enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'pacientes'), where('ownerId', '==', this.auth.currentUser!.uid)), {
          idField: 'id',
        }) as Observable<ConId<PacienteGuardado>[]>,
    );
    return guardados.pipe(
      switchMap((lista) => Promise.all(lista.map((p) => this.descifrar(p)))),
      map((lista) => lista.sort(alfabetico)),
    );
  }

  paciente(id: string) {
    const guardado = enContexto(
      this.injector,
      () => docData(doc(this.firestore, 'pacientes', id), { idField: 'id' }) as Observable<ConId<PacienteGuardado> | undefined>,
    );
    return guardado.pipe(switchMap((p) => (p ? this.descifrar(p) : of(undefined))));
  }

  async crear(datos: DatosPaciente) {
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'pacientes')));
    const cifrados = Bytes.fromUint8Array(await cifrarJson(this.clave.usar(), datos));
    const paciente = { ownerId: this.auth.currentUser!.uid, datos: cifrados, creado: serverTimestamp() };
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

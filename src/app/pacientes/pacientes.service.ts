import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { Bytes, collection, collectionData, doc, docData, Firestore, orderBy, query, serverTimestamp, where } from '@angular/fire/firestore';
import { combineLatest, firstValueFrom, map, Observable, of, shareReplay, switchMap } from 'rxjs';
import { cifrarJson, descifrarJson } from '../cifrado/cifrado';
import { ClaveService } from '../cifrado/clave.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Seudonimos, seudonimosDe } from '../shared/seudonimos';
import { Autor, ConId, DatosPaciente, MensajePaciente, Paciente, PacienteGuardado } from '../shared/modelo';

const alfabetico = (a: Paciente, b: Paciente) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });

// Lo que identifica al paciente se cifra al guardar y se descifra al leer, con la clave de la médica (cifrado/).
// Por eso el orden alfabético y la búsqueda se hacen en el cliente.
// El texto clínico se guarda seudonimizado (sin los datos del paciente) y se lee con los datos reales (parte 23)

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

  private readonly seudonimosPorPaciente = new Map<string, Observable<Seudonimos>>();

  // Para seudonimizar al guardar y volver a poner los datos reales al leer. Un solo listener (y un solo descifrado)
  // por paciente, compartido por todas las pantallas abiertas
  seudonimos(pacienteId: string) {
    if (!this.seudonimosPorPaciente.has(pacienteId)) {
      const compartido = this.paciente(pacienteId).pipe(
        map((paciente) => seudonimosDe(paciente!)),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
      this.seudonimosPorPaciente.set(pacienteId, compartido);
    }
    return this.seudonimosPorPaciente.get(pacienteId)!;
  }

  // Un mensaje recién guardado puede llegar sin la hora del servidor (Firestore resuelve el guardado antes de
  // actualizar los listeners abiertos): 'estimate' pone la hora local hasta que llega la del servidor
  mensajes(pacienteId: string) {
    const guardados = enContexto(
      this.injector,
      () =>
        collectionData(query(collection(this.firestore, 'pacientes', pacienteId, 'mensajes'), orderBy('creado')), {
          idField: 'id',
          serverTimestamps: 'estimate',
        }) as Observable<ConId<MensajePaciente>[]>,
    );
    return combineLatest([guardados, this.seudonimos(pacienteId)]).pipe(
      map(([lista, seudonimos]) => lista.map((mensaje) => ({ ...mensaje, texto: seudonimos.mostrar(mensaje.texto) }))),
    );
  }

  async enviarMensaje(pacienteId: string, texto: string, autor: Autor = 'medica') {
    const seudonimos = await firstValueFrom(this.seudonimos(pacienteId));
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'pacientes', pacienteId, 'mensajes')));
    const mensaje = { autor, texto: seudonimos.ocultar(texto), creado: serverTimestamp() };
    await this.registro.guardar((lote) => lote.set(ref, mensaje), 'editar', 'paciente', pacienteId, pacienteId);
  }
}

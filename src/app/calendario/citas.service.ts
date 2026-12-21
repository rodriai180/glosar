import { EnvironmentInjector, Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collection, collectionData, doc, Firestore, orderBy, query, Timestamp, where } from '@angular/fire/firestore';
import { firstValueFrom, Observable } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import { enContexto } from '../shared/contexto';
import { Cita, ConId } from '../shared/modelo';
import { GoogleCalendarService, tituloDeCita } from './google-calendar.service';

export interface DatosCita {
  pacienteId: string;
  inicio: Date;
  duracionMinutos: number;
}

// Citas en Firestore y, si Google Calendar está conectado, su evento en Google. Primero Google y después Firestore,
// así el id del evento se guarda en la misma escritura que la cita
@Injectable({ providedIn: 'root' })
export class CitasService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly google = inject(GoogleCalendarService);
  private readonly pacientes = inject(PacientesService);

  // Citas que empiezan en [desde, hasta), por hora
  citas(desde: Date, hasta: Date) {
    return enContexto(
      this.injector,
      () =>
        collectionData(
          query(
            collection(this.firestore, 'citas'),
            where('ownerId', '==', this.auth.currentUser!.uid),
            where('inicio', '>=', Timestamp.fromDate(desde)),
            where('inicio', '<', Timestamp.fromDate(hasta)),
            orderBy('inicio'),
          ),
          { idField: 'id' },
        ) as Observable<ConId<Cita>[]>,
    );
  }

  // La cita no guarda el nombre (se guarda cifrado en el paciente): se busca en la lista ya descifrada
  private async datosEvento(cita: Pick<Cita, 'pacienteId' | 'duracionMinutos'>, inicio: Date) {
    const paciente = (await firstValueFrom(this.pacientes.pacientes())).find((p) => p.id === cita.pacienteId);
    if (!paciente) throw new Error('No existe un paciente con ese id.');
    return { titulo: tituloDeCita(paciente.nombre), inicio, duracionMinutos: cita.duracionMinutos };
  }

  async crear(datos: DatosCita) {
    const googleEventId = this.google.conectado() ? await this.google.crear(await this.datosEvento(datos, datos.inicio)) : null;
    const ref = enContexto(this.injector, () => doc(collection(this.firestore, 'citas')));
    const cita = {
      ...datos,
      ownerId: this.auth.currentUser!.uid,
      inicio: Timestamp.fromDate(datos.inicio),
      consultaId: null,
      googleEventId,
    };
    await this.registro.guardar((lote) => lote.set(ref, cita), 'crear', 'cita', ref.id, datos.pacienteId);
    return ref.id;
  }

  // Si la cita tiene evento en Google, hay que estar conectado (la agenda conecta antes de mover o cancelar)
  async mover(cita: ConId<Cita>, inicio: Date) {
    if (cita.googleEventId) await this.google.mover(cita.googleEventId, await this.datosEvento(cita, inicio));
    const ref = enContexto(this.injector, () => doc(this.firestore, 'citas', cita.id));
    await this.registro.guardar((lote) => lote.update(ref, { inicio: Timestamp.fromDate(inicio) }), 'editar', 'cita', cita.id, cita.pacienteId);
  }

  async cancelar(cita: ConId<Cita>) {
    if (cita.googleEventId) await this.google.borrar(cita.googleEventId);
    const ref = enContexto(this.injector, () => doc(this.firestore, 'citas', cita.id));
    await this.registro.guardar((lote) => lote.delete(ref), 'borrar', 'cita', cita.id, cita.pacienteId);
  }

  async vincularConsulta(citaId: string, pacienteId: string, consultaId: string) {
    const ref = enContexto(this.injector, () => doc(this.firestore, 'citas', citaId));
    await this.registro.guardar((lote) => lote.update(ref, { consultaId }), 'editar', 'cita', citaId, pacienteId);
  }

  // Al conectar Google Calendar se mandan las citas futuras que se agendaron sin conexión
  async sincronizarPendientes() {
    const ahora = new Date();
    const futuras = await firstValueFrom(this.citas(ahora, new Date(ahora.getFullYear() + 10, 0, 1)));
    for (const cita of futuras.filter((c) => !c.googleEventId)) {
      const googleEventId = await this.google.crear(await this.datosEvento(cita, cita.inicio.toDate()));
      const ref = enContexto(this.injector, () => doc(this.firestore, 'citas', cita.id));
      await this.registro.guardar((lote) => lote.update(ref, { googleEventId }), 'editar', 'cita', cita.id, cita.pacienteId);
    }
  }
}

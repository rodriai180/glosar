import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { collection, collectionData, doc, Firestore, orderBy, query, Timestamp, where } from '@angular/fire/firestore';
import { firstValueFrom, Observable } from 'rxjs';
import { RegistroService } from '../registro/registro.service';
import { Cita, ConId } from '../shared/modelo';
import { GoogleCalendarService } from './google-calendar.service';

export interface DatosCita {
  pacienteId: string;
  pacienteNombre: string;
  inicio: Date;
  duracionMinutos: number;
}

const datosEvento = (cita: Pick<Cita, 'pacienteNombre' | 'duracionMinutos'>, inicio: Date) => ({
  nombre: cita.pacienteNombre,
  inicio,
  duracionMinutos: cita.duracionMinutos,
});

// Citas en Firestore y, si Google Calendar está conectado, su evento en Google. Primero Google y después Firestore,
// así el id del evento se guarda en la misma escritura que la cita
@Injectable({ providedIn: 'root' })
export class CitasService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registro = inject(RegistroService);
  private readonly google = inject(GoogleCalendarService);

  // @angular/fire espera las llamadas dentro de un contexto de inyección
  private enContexto<T>(fn: () => T) {
    return runInInjectionContext(this.injector, fn);
  }

  // Citas que empiezan en [desde, hasta), por hora
  citas(desde: Date, hasta: Date) {
    return this.enContexto(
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

  async crear(datos: DatosCita) {
    const googleEventId = this.google.conectado() ? await this.google.crear(datosEvento(datos, datos.inicio)) : null;
    const ref = this.enContexto(() => doc(collection(this.firestore, 'citas')));
    const cita = { ...datos, ownerId: this.auth.currentUser!.uid, inicio: Timestamp.fromDate(datos.inicio), consultaId: null, googleEventId };
    await this.registro.guardar((lote) => lote.set(ref, cita), 'crear', 'cita', ref.id, datos.pacienteId);
    return ref.id;
  }

  // Si la cita tiene evento en Google, hay que estar conectado (la agenda conecta antes de mover o cancelar)
  async mover(cita: ConId<Cita>, inicio: Date) {
    if (cita.googleEventId) await this.google.mover(cita.googleEventId, datosEvento(cita, inicio));
    const ref = this.enContexto(() => doc(this.firestore, 'citas', cita.id));
    await this.registro.guardar((lote) => lote.update(ref, { inicio: Timestamp.fromDate(inicio) }), 'editar', 'cita', cita.id, cita.pacienteId);
  }

  async cancelar(cita: ConId<Cita>) {
    if (cita.googleEventId) await this.google.borrar(cita.googleEventId);
    const ref = this.enContexto(() => doc(this.firestore, 'citas', cita.id));
    await this.registro.guardar((lote) => lote.delete(ref), 'borrar', 'cita', cita.id, cita.pacienteId);
  }

  async vincularConsulta(citaId: string, pacienteId: string, consultaId: string) {
    const ref = this.enContexto(() => doc(this.firestore, 'citas', citaId));
    await this.registro.guardar((lote) => lote.update(ref, { consultaId }), 'editar', 'cita', citaId, pacienteId);
  }

  // Al conectar Google Calendar se mandan las citas futuras que se agendaron sin conexión
  async sincronizarPendientes() {
    const ahora = new Date();
    const futuras = await firstValueFrom(this.citas(ahora, new Date(ahora.getFullYear() + 10, 0, 1)));
    for (const cita of futuras.filter((c) => !c.googleEventId)) {
      const googleEventId = await this.google.crear(datosEvento(cita, cita.inicio.toDate()));
      const ref = this.enContexto(() => doc(this.firestore, 'citas', cita.id));
      await this.registro.guardar((lote) => lote.update(ref, { googleEventId }), 'editar', 'cita', cita.id, cita.pacienteId);
    }
  }
}

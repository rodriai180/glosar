import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

// Lo mínimo de Google Identity Services (https://accounts.google.com/gsi/client) que usa la app
declare const google: {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (respuesta: { access_token: string; expires_in: number; error?: string }) => void;
        error_callback: (error: { type: string }) => void;
      }): { requestAccessToken(): void };
    };
  };
};

const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
// Solo permiso sobre los eventos, no sobre el resto del calendario
const ALCANCE = 'https://www.googleapis.com/auth/calendar.events';
const CLAVE = 'glosar-google-calendar';

export interface DatosEvento {
  titulo: string;
  inicio: Date;
  duracionMinutos: number;
}

export class ErrorGoogle extends Error {}

// Lo único que se manda a Google: las iniciales del paciente y la hora ("Consulta M. L."). Nunca datos clínicos
export function tituloDeCita(nombre: string) {
  const iniciales = nombre.split(/\s+/).filter(Boolean).map((palabra) => `${palabra[0].toUpperCase()}.`);
  return `Consulta ${iniciales.join(' ')}`;
}

export function evento({ titulo, inicio, duracionMinutos }: DatosEvento) {
  return {
    summary: titulo,
    start: { dateTime: inicio.toISOString() },
    end: { dateTime: new Date(inicio.getTime() + duracionMinutos * 60_000).toISOString() },
  };
}

// Sincronización en un solo sentido, de la app a Google Calendar. El permiso dura una hora y queda solo en esta pestaña:
// después hay que volver a conectar (un toque, Google ya recuerda la cuenta)
@Injectable({ providedIn: 'root' })
export class GoogleCalendarService {
  readonly configurado = !!environment.googleClientId;
  readonly listo = signal(false);
  private readonly acceso = signal<{ token: string; vence: number } | null>(JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null'));
  private script?: Promise<void>;

  conectado() {
    return (this.acceso()?.vence ?? 0) > Date.now();
  }

  // Se carga al abrir la agenda: el pedido de permiso tiene que salir directo del toque en "Conectar"
  cargar() {
    return (this.script ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.onload = () => {
        this.listo.set(true);
        resolve();
      };
      script.onerror = reject;
      document.head.append(script);
    }));
  }

  conectar() {
    return new Promise<void>((resolve, reject) => {
      google.accounts.oauth2
        .initTokenClient({
          client_id: environment.googleClientId,
          scope: ALCANCE,
          callback: (respuesta) => {
            if (respuesta.error) return reject(new ErrorGoogle(respuesta.error));
            // Un minuto de margen para no usar un permiso que vence en medio de la llamada
            const acceso = { token: respuesta.access_token, vence: Date.now() + (respuesta.expires_in - 60) * 1000 };
            sessionStorage.setItem(CLAVE, JSON.stringify(acceso));
            this.acceso.set(acceso);
            resolve();
          },
          error_callback: (error) => reject(new ErrorGoogle(error.type)),
        })
        .requestAccessToken();
    });
  }

  private desconectar() {
    sessionStorage.removeItem(CLAVE);
    this.acceso.set(null);
  }

  private async llamar(metodo: 'POST' | 'PATCH' | 'DELETE', ruta: string, cuerpo?: object) {
    if (!this.conectado()) throw new ErrorGoogle('Google Calendar no está conectado.');
    const respuesta = await fetch(API + ruta, {
      method: metodo,
      headers: { Authorization: `Bearer ${this.acceso()!.token}`, 'Content-Type': 'application/json' },
      body: cuerpo && JSON.stringify(cuerpo),
    });
    if (respuesta.status === 401) this.desconectar();
    // Un evento que ya no existe en Google (lo borraron allá) ya está cancelado
    const yaBorrado = metodo === 'DELETE' && (respuesta.status === 404 || respuesta.status === 410);
    if (!respuesta.ok && !yaBorrado) throw new ErrorGoogle(`Google Calendar respondió ${respuesta.status}`);
    return respuesta;
  }

  async crear(datos: DatosEvento): Promise<string> {
    return (await (await this.llamar('POST', '', evento(datos))).json()).id;
  }

  async mover(eventoId: string, datos: DatosEvento) {
    await this.llamar('PATCH', `/${eventoId}`, evento(datos));
  }

  async borrar(eventoId: string) {
    await this.llamar('DELETE', `/${eventoId}`);
  }
}

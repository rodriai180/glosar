import { Injectable } from '@angular/core';

// Grabación en tramos para el modo en vivo: el micrófono queda abierto y cada tramo es un MediaRecorder nuevo,
// así cada audio es un archivo completo que Gemini puede leer solo
@Injectable({ providedIn: 'root' })
export class GrabadoraEnTramos {
  private microfono?: MediaStream;
  private grabador?: MediaRecorder;
  private bloqueo?: WakeLockSentinel;
  private audio?: Promise<Blob>;

  // Si la médica no da permiso, getUserMedia falla con NotAllowedError. La pantalla queda encendida mientras graba
  async abrir() {
    this.microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.bloqueo = await navigator.wakeLock.request('screen').catch(() => undefined);
  }

  empezarTramo() {
    const partes: Blob[] = [];
    const grabador = new MediaRecorder(this.microfono!);
    grabador.ondataavailable = (evento) => partes.push(evento.data);
    this.audio = new Promise((resolve) => (grabador.onstop = () => resolve(new Blob(partes, { type: grabador.mimeType }))));
    this.grabador = grabador;
    grabador.start();
  }

  // El audio del tramo en curso
  cortarTramo() {
    this.grabador!.stop();
    return this.audio!;
  }

  // Apaga el micrófono y deja que la pantalla se apague
  cerrar() {
    this.microfono?.getTracks().forEach((pista) => pista.stop());
    void this.bloqueo?.release();
    this.microfono = this.grabador = this.bloqueo = this.audio = undefined;
  }
}

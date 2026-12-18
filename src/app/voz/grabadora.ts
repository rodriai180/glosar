import { Injectable } from '@angular/core';

// Graba del micrófono con MediaRecorder. Chrome graba audio/webm y Safari audio/mp4; Gemini acepta los dos
@Injectable({ providedIn: 'root' })
export class Grabadora {
  private grabador?: MediaRecorder;
  private partes: Blob[] = [];

  // Si la médica no da permiso, getUserMedia falla con NotAllowedError
  async iniciar() {
    const microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.partes = [];
    this.grabador = new MediaRecorder(microfono);
    this.grabador.ondataavailable = (evento) => this.partes.push(evento.data);
    this.grabador.start();
  }

  // Devuelve el audio en memoria y apaga el micrófono
  detener() {
    const grabador = this.grabador!;
    return new Promise<Blob>((resolve) => {
      grabador.onstop = () => {
        grabador.stream.getTracks().forEach((pista) => pista.stop());
        resolve(new Blob(this.partes, { type: grabador.mimeType }));
      };
      grabador.stop();
    });
  }
}

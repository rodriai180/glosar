import { Injectable } from '@angular/core';

// Graba del micrófono con MediaRecorder. Chrome graba audio/webm y Safari audio/mp4; Gemini acepta los dos
@Injectable({ providedIn: 'root' })
export class Grabadora {
  private grabador?: MediaRecorder;
  private partes: Blob[] = [];

  // Si la médica no da permiso, getUserMedia falla con NotAllowedError. El permiso puede tardar: si para entonces ya no
  // hace falta (cerró el chat o se fue de la pantalla), apaga el micrófono sin empezar a grabar
  async iniciar(sigue = () => true) {
    const microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!sigue()) {
      microfono.getTracks().forEach((pista) => pista.stop());
      return;
    }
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

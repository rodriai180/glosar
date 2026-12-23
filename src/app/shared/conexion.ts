import { Injectable, signal } from '@angular/core';

// Si hay conexión. Sin ella, Firestore responde con lo que tiene en memoria: una lista vacía puede ser solo falta de datos,
// así que no se dice que no hay nada
@Injectable({ providedIn: 'root' })
export class Conexion {
  private readonly estado = signal(navigator.onLine);
  readonly enLinea = this.estado.asReadonly();

  constructor() {
    addEventListener('online', () => this.estado.set(true));
    addEventListener('offline', () => this.estado.set(false));
  }

  // Lo que dice una lista vacía
  siVacio(texto: string) {
    return this.enLinea() ? texto : 'Sin conexión. Se ve cuando vuelva la señal.';
  }
}

import { effect, inject, Injectable, signal } from '@angular/core';
import { ClaveService } from '../cifrado/clave.service';
import { Eventos } from '../evolucion/eventos';
import { InformeSeccion } from '../shared/modelo';

// Con qué se armó un borrador: si la consulta cambia después (notas, fecha, motivo, plantilla), el cierre lo detecta
export interface OrigenBorrador {
  plantilla: string;
  datos: string;
}

export interface BorradorInforme {
  secciones: InformeSeccion[];
  eventos: Eventos;
  origen: OrigenBorrador;
}

// El borrador del cierre, por consulta, solo en memoria, hasta confirmar o generar de nuevo: volver a la consulta no lo
// pierde ni vuelve a llamar a la IA. Tiene el texto clínico con los datos reales, así que se olvida junto con la clave
// (al salir, al recargar o a los 30 minutos sin uso)
@Injectable({ providedIn: 'root' })
export class BorradoresInforme {
  private readonly borradores = new Map<string, BorradorInforme>();
  private readonly clave = inject(ClaveService).clave;

  constructor() {
    effect(() => {
      if (!this.clave()) this.borradores.clear();
    });
  }

  // Avisa a la pantalla abierta cuando llega un borrador pedido desde una entrada anterior
  private readonly cambios = signal(0);

  leer(consultaId: string) {
    this.cambios();
    return this.borradores.get(consultaId);
  }

  guardar(consultaId: string, borrador: BorradorInforme) {
    // Una respuesta de la IA que llega con la app ya bloqueada no se guarda
    if (!this.clave()) return;
    this.borradores.set(consultaId, borrador);
    this.cambios.update((n) => n + 1);
  }

  olvidar(consultaId: string) {
    this.borradores.delete(consultaId);
  }
}

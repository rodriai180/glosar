import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { evolucionComoTexto } from '../evolucion/evolucion';
import { EvolucionService } from '../evolucion/evolucion.service';
import { diaIso } from '../shared/fechas';
import { historiaDelPaciente } from './historia';
import { PacientesService } from './pacientes.service';

// Lee de Firestore todo lo del paciente: para la IA (como texto) y para exportarlo
@Injectable({ providedIn: 'root' })
export class HistoriaService {
  private readonly pacientes = inject(PacientesService);
  private readonly consultas = inject(ConsultasService);
  private readonly evolucion = inject(EvolucionService);

  async datos(pacienteId: string) {
    const paciente = (await firstValueFrom(this.pacientes.paciente(pacienteId)))!;
    const consultas = await firstValueFrom(this.consultas.consultas(pacienteId));
    const conNotas = await Promise.all(
      consultas.map(async (consulta) => ({ consulta, notas: await firstValueFrom(this.consultas.mensajes(pacienteId, consulta.id)) })),
    );
    const chatGeneral = await firstValueFrom(this.pacientes.mensajes(pacienteId));
    return { paciente, consultas: conNotas, chatGeneral };
  }

  // Con la medicación y la paraclínica confirmadas, para que la IA responda con lo mismo que muestra la pestaña Evolución
  async historia(pacienteId: string) {
    const { paciente, consultas, chatGeneral } = await this.datos(pacienteId);
    const medicacion = await firstValueFrom(this.evolucion.medicacion(pacienteId));
    const paraclinica = await firstValueFrom(this.evolucion.paraclinica(pacienteId));
    const fechas = new Map(consultas.map(({ consulta }) => [consulta.id, consulta.fecha.toDate()]));
    const hoy = new Date();
    return historiaDelPaciente(paciente, consultas, chatGeneral, hoy, evolucionComoTexto(medicacion, paraclinica, fechas, diaIso(hoy)));
  }
}

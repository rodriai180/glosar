import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { historiaDelPaciente } from './historia';
import { PacientesService } from './pacientes.service';

// Lee de Firestore todo lo del paciente: para la IA (como texto) y para exportarlo
@Injectable({ providedIn: 'root' })
export class HistoriaService {
  private readonly pacientes = inject(PacientesService);
  private readonly consultas = inject(ConsultasService);

  async datos(pacienteId: string) {
    const paciente = (await firstValueFrom(this.pacientes.paciente(pacienteId)))!;
    const consultas = await firstValueFrom(this.consultas.consultas(pacienteId));
    const conNotas = await Promise.all(
      consultas.map(async (consulta) => ({ consulta, notas: await firstValueFrom(this.consultas.mensajes(pacienteId, consulta.id)) })),
    );
    const chatGeneral = await firstValueFrom(this.pacientes.mensajes(pacienteId));
    return { paciente, consultas: conNotas, chatGeneral };
  }

  async historia(pacienteId: string) {
    const { paciente, consultas, chatGeneral } = await this.datos(pacienteId);
    return historiaDelPaciente(paciente, consultas, chatGeneral);
  }
}

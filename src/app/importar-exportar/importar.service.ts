import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { Eventos } from '../evolucion/eventos';
import { EvolucionService } from '../evolucion/evolucion.service';
import { limpiarEventos } from '../evolucion/revisar-eventos';
import { IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import {
  ESQUEMA_EVENTOS_DEL_HISTORIAL,
  ESQUEMA_PLANTILLA,
  eventosDelHistorial,
  lotesDeEventos,
  pedidoDeEventos,
  pedidoDePlantilla,
  PlantillaPropuesta,
  plantillaDesdeRespuesta,
} from './historial';
import { ArchivoImportado, ConsultaImportada } from './markdown';

@Injectable({ providedIn: 'root' })
export class ImportarService {
  private readonly pacientes = inject(PacientesService);
  private readonly consultas = inject(ConsultasService);
  private readonly registro = inject(RegistroService);
  private readonly evolucion = inject(EvolucionService);
  private readonly ia = inject(IaService);

  // De a una escritura y el paciente primero: las reglas de las consultas leen al paciente para saber su dueño
  async importar(archivo: ArchivoImportado, nombre: string, documento: string) {
    const pacienteId = await this.pacientes.crear({ nombre, documento, fechaNacimiento: null, telefono: null, email: null, direccion: null });
    if (archivo.antecedentes) await this.pacientes.enviarMensaje(pacienteId, `Importado del archivo:\n${archivo.antecedentes}`);
    const consultaIds: string[] = [];
    for (const consulta of archivo.consultas) consultaIds.push(await this.consultas.importar(pacienteId, consulta));
    await this.registro.registrar('importar', 'paciente', pacienteId, pacienteId);
    return { pacienteId, consultaIds };
  }

  // Las llamadas a la IA (parte 30) van después de crear el paciente, con sus seudónimos: el nombre y el documento
  // del archivo no salen de la app
  private seudonimos(pacienteId: string) {
    return firstValueFrom(this.pacientes.seudonimos(pacienteId));
  }

  // Una sola llamada para todo el archivo: un Eventos por consulta, para que la médica los revise juntos
  async extraerEventos(pacienteId: string, consultas: ConsultaImportada[]) {
    const respuesta = await this.ia.extraer<{ consultas?: Record<string, unknown>[] }>(pedidoDeEventos(consultas), ESQUEMA_EVENTOS_DEL_HISTORIAL, await this.seudonimos(pacienteId));
    return eventosDelHistorial(respuesta, consultas);
  }

  // Lo confirmado, en lotes de consultas enteras con su entrada del registro: un historial largo no entra en un solo lote
  async guardarEventos(pacienteId: string, consultaIds: string[], eventos: Eventos[]) {
    const seudonimos = await this.seudonimos(pacienteId);
    const confirmados = eventos.map(limpiarEventos);
    for (const consultas of lotesDeEventos(confirmados)) {
      await this.registro.guardar(
        (lote) => consultas.forEach((i) => this.evolucion.agregar(lote, pacienteId, consultaIds[i], confirmados[i], seudonimos)),
        'importar',
        'paciente',
        pacienteId,
        pacienteId,
      );
    }
  }

  // Si la IA igual copia un dato del paciente, queda como marcador: la plantilla se guarda fuera del paciente, sin cifrar
  async proponerPlantilla(pacienteId: string, consultas: ConsultaImportada[]): Promise<PlantillaPropuesta> {
    const seudonimos = await this.seudonimos(pacienteId);
    const respuesta = await this.ia.extraer<Parameters<typeof plantillaDesdeRespuesta>[0]>(pedidoDePlantilla(consultas), ESQUEMA_PLANTILLA, seudonimos);
    return plantillaDesdeRespuesta(seudonimos.ocultarTodo(respuesta));
  }
}

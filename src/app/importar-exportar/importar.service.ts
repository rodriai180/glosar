import { Injectable, inject } from '@angular/core';
import { ConsultasService } from '../consultas/consultas.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import { ArchivoImportado } from './markdown';

@Injectable({ providedIn: 'root' })
export class ImportarService {
  private readonly pacientes = inject(PacientesService);
  private readonly consultas = inject(ConsultasService);
  private readonly registro = inject(RegistroService);

  // De a una escritura y el paciente primero: las reglas de las consultas leen al paciente para saber su dueño
  async importar(archivo: ArchivoImportado, nombre: string, documento: string) {
    const pacienteId = await this.pacientes.crear({ nombre, documento, fechaNacimiento: null, telefono: null, email: null, direccion: null });
    if (archivo.antecedentes) await this.pacientes.enviarMensaje(pacienteId, `Importado del archivo:\n${archivo.antecedentes}`);
    for (const consulta of archivo.consultas) await this.consultas.importar(pacienteId, consulta);
    await this.registro.registrar('importar', 'paciente', pacienteId, pacienteId);
    return pacienteId;
  }
}

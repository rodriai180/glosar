// Tipos del modelo de datos. Ver docs/MODELO_DATOS.md
import { Timestamp } from 'firebase/firestore';

export type Autor = 'medica' | 'ia';

// Documento leído con su id
export type ConId<T> = T & { id: string };

export interface Medico {
  nombre: string;
  email: string;
  plantillaPredeterminadaId: string | null;
}

export interface Paciente {
  ownerId: string;
  nombre: string;
  documento: string;
  fechaNacimiento: string | null;
  telefono: string | null;
  creado: Timestamp;
}

export interface MensajePaciente {
  autor: Autor;
  texto: string;
  creado: Timestamp;
}

export const TIPOS_CONSULTA = ['Primera vez', 'Control', 'Urgencia', 'Otra'] as const;
export type TipoConsulta = (typeof TIPOS_CONSULTA)[number];

export interface Informe {
  texto: string;
  plantillaId: string | null;
  plantillaNombre: string;
  confirmado: Timestamp;
}

export interface Consulta {
  fecha: Timestamp;
  tipo: TipoConsulta;
  motivo: string;
  estado: 'abierta' | 'cerrada';
  cerrada: Timestamp | null;
  informe: Informe | null;
  creado: Timestamp;
}

export interface MensajeConsulta {
  autor: Autor;
  origen: 'texto' | 'voz';
  texto: string;
  posterior: boolean;
  creado: Timestamp;
}

export interface Plantilla {
  ownerId: string;
  nombre: string;
  contenido: string;
  creado: Timestamp;
}

export interface Cita {
  ownerId: string;
  pacienteId: string;
  pacienteNombre: string;
  inicio: Timestamp;
  duracionMinutos: number;
  consultaId: string | null;
  googleEventId: string | null;
}

export interface UsoIa {
  ownerId: string;
  fecha: string;
  llamadas: number;
}

export interface EntradaRegistro {
  ownerId: string;
  usuarioId: string;
  accion: 'ver' | 'crear' | 'editar' | 'cerrar' | 'borrar' | 'exportar' | 'importar';
  entidad: 'paciente' | 'consulta' | 'cita' | 'plantilla';
  entidadId: string;
  pacienteId: string | null;
  fecha: Timestamp;
}

// Tipos del modelo de datos. Ver docs/MODELO_DATOS.md
import { Bytes, Timestamp } from 'firebase/firestore';

export type Autor = 'medica' | 'ia';

// Documento leído con su id
export type ConId<T> = T & { id: string };

export const TIPOS_HISTORIA = [
  'Geriatría (VGI)',
  'Seguimiento geriátrico',
  'Medicina interna',
  'Emergencia',
] as const;
export type TipoHistoria = (typeof TIPOS_HISTORIA)[number];

export interface Medico {
  nombre: string;
  email: string;
  plantillaPredeterminadaId: string | null;
  plantillasPorTipo?: Partial<Record<TipoHistoria, string>>;
}

// Un campo cifrado: IV de 12 bytes seguido del texto cifrado con AES-GCM 256 (parte 22)
export type Cifrado = Bytes;

// La clave de datos de la médica, cifrada con una clave derivada (PBKDF2-SHA256) de la frase o del código de recuperación
export interface Envoltorio {
  sal: Bytes;
  iteraciones: number;
  claveEnvuelta: Cifrado;
}

export interface ClaveMedica {
  ownerId: string;
  frase: Envoltorio;
  recuperacion: Envoltorio;
  creado: Timestamp;
  actualizado: Timestamp;
}

// Lo que identifica al paciente: se guarda cifrado, como JSON, en el campo datos
export interface DatosPaciente {
  nombre: string;
  documento: string;
  fechaNacimiento: string | null;
  telefono: string | null;
  email: string | null;
  direccion: string | null;
}

// El documento tal como está en Firestore
export interface PacienteGuardado {
  ownerId: string;
  datos: Cifrado;
  creado: Timestamp;
}

// El paciente con sus datos ya descifrados, como lo usa la app
export type Paciente = Omit<PacienteGuardado, 'datos'> & DatosPaciente;

export interface MensajePaciente {
  autor: Autor;
  texto: string;
  creado: Timestamp;
}

export const TIPOS_CONSULTA = ['Primera vez', 'Control', 'Urgencia', 'Otra'] as const;
export type TipoConsulta = (typeof TIPOS_CONSULTA)[number];

// Plantillas estructuradas (parte 24). Los ítems y rangos de cada escala están en el código
export type Escala = 'lawton' | 'barthel' | 'pfeiffer' | 'yesavage';

export interface Campo {
  nombre: string;
  tipo: 'texto' | 'lista' | 'escala';
  escala?: Escala;
}

// Una sección sin campos es un único campo de texto con el título de la sección
export interface Seccion {
  titulo: string;
  instruccion: string;
  campos: Campo[];
}

export interface PlantillaCopia {
  id: string;
  nombre: string;
  secciones: Seccion[];
}

// De una escala se guardan las respuestas de cada ítem (null = no evaluado); el puntaje lo calcula el código
export type InformeCampo =
  | { nombre: string; tipo: 'texto'; valor: string }
  | { nombre: string; tipo: 'lista'; valor: string[] }
  | { nombre: string; tipo: 'escala'; escala: Escala; valor: (number | null)[] };

export interface InformeSeccion {
  titulo: string;
  campos: InformeCampo[];
}

// v1 (y los importados): texto; v2: secciones
export interface Informe {
  texto?: string;
  secciones?: InformeSeccion[];
  plantillaId: string | null;
  plantillaNombre: string;
  confirmado: Timestamp;
}

export interface Consulta {
  fecha: Timestamp;
  tipo: TipoConsulta;
  tipoHistoria?: TipoHistoria;
  plantilla?: PlantillaCopia;
  motivo: string;
  estado: 'abierta' | 'cerrada';
  cerrada: Timestamp | null;
  seccionesCubiertas?: string[];
  informe: Informe | null;
  creado: Timestamp;
}

export interface MensajeConsulta {
  autor: Autor;
  origen: 'texto' | 'voz' | 'vivo';
  texto: string;
  posterior: boolean;
  creado: Timestamp;
}

// Error de carga en medicación o paraclínica: anula el registro anulaId, que queda en el historial
export interface Anulacion {
  tipo: 'anulacion';
  anulaId: string;
  consultaId: string;
  creado: Timestamp;
}

export interface MovimientoMedicacion {
  tipo: 'inicio' | 'cambio' | 'suspension';
  farmaco: string;
  dosis: string | null;
  farmacoAnterior: string | null;
  dosisAnterior: string | null;
  fecha: string;
  motivo: string | null;
  consultaId: string;
  creado: Timestamp;
}

export type EventoMedicacion = MovimientoMedicacion | Anulacion;

export interface ResultadoParaclinica {
  tipo: 'resultado';
  estudio: string;
  valor: number | string;
  unidad: string | null;
  fecha: string;
  consultaId: string;
  adjuntoId: string | null;
  creado: Timestamp;
}

export type RegistroParaclinica = ResultadoParaclinica | Anulacion;

export interface Adjunto {
  consultaId: string;
  tipo: 'foto' | 'pdf';
  mime: string;
  tamano: number;
  trozos: number;
  titulo: string;
  fechaEstudio: string | null;
  creado: Timestamp;
}

export interface TrozoAdjunto {
  datos: Cifrado;
}

export interface Pendiente {
  texto: string;
  autor: Autor;
  consultaOrigenId: string;
  estado: 'pendiente' | 'hecho' | 'descartado';
  consultaCierreId: string | null;
  creado: Timestamp;
}

export interface Plantilla {
  ownerId: string;
  nombre: string;
  tipoHistoria?: TipoHistoria | null;
  secciones?: Seccion[];
  // Solo en plantillas de la v1: se abren como una sección y al guardarlas pasan a secciones
  contenido?: string;
  creado: Timestamp;
}

export interface Cita {
  ownerId: string;
  pacienteId: string;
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
  entidad:
    | 'paciente'
    | 'consulta'
    | 'cita'
    | 'plantilla'
    | 'clave'
    | 'medicacion'
    | 'paraclinica'
    | 'adjunto'
    | 'pendiente'
    | 'guia';
  entidadId: string;
  pacienteId: string | null;
  fecha: Timestamp;
}

export interface Guia {
  ownerId: string;
  nombre: string;
  sociedad: string;
  anio: number;
  especialidad: string;
  fragmentos: number;
  creado: Timestamp;
}

export interface FragmentoGuia {
  orden: number;
  seccion: string;
  texto: string;
}

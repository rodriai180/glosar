import { formatDate } from '@angular/common';
import { effect, Injectable, inject, signal } from '@angular/core';
import { Content, FunctionCall, FunctionDeclaration, FunctionResponsePart, Schema } from '@angular/fire/ai';
import { Timestamp } from '@angular/fire/firestore';
import { firstValueFrom } from 'rxjs';
import { CitasService } from '../calendario/citas.service';
import { ClaveService } from '../cifrado/clave.service';
import { ErrorIa, INSTRUCCION_SISTEMA, IaService } from '../ia/ia.service';
import { coincide } from '../pacientes/busqueda';
import { PacientesService } from '../pacientes/pacientes.service';
import { MensajeChat } from '../shared/chat';
import { paraInput, sumarDias } from '../shared/fechas';
import { Autor } from '../shared/modelo';
import { SeudonimosDeVarios } from '../shared/seudonimos';
import { sinMarkdown } from '../shared/texto';

export const FUNCIONES: FunctionDeclaration[] = [
  {
    name: 'buscar_paciente',
    description: 'Busca pacientes de la médica por nombre o documento. Devuelve los que coinciden, con su id.',
    parameters: Schema.object({ properties: { texto: Schema.string({ description: 'Nombre, apellido o documento' }) } }),
  },
  {
    name: 'crear_cita',
    description: 'Agenda una cita para un paciente.',
    parameters: Schema.object({
      properties: {
        paciente_id: Schema.string({ description: 'Id que devolvió buscar_paciente' }),
        inicio: Schema.string({ description: 'Fecha y hora local, en formato AAAA-MM-DDTHH:MM' }),
        duracion_minutos: Schema.integer({ description: 'Duración; si la médica no la dice, 30' }),
      },
      optionalProperties: ['duracion_minutos'],
    }),
  },
  {
    name: 'abrir_consulta_nueva',
    description: 'Abre el formulario de consulta nueva de un paciente, para que la médica la confirme.',
    parameters: Schema.object({
      properties: {
        paciente_id: Schema.string({ description: 'Id que devolvió buscar_paciente' }),
        motivo: Schema.string({ description: 'Motivo de la consulta, si la médica lo dijo' }),
      },
      optionalProperties: ['motivo'],
    }),
  },
  {
    name: 'citas_del_dia',
    description: 'Lista las citas de un día, con la hora y el paciente.',
    parameters: Schema.object({ properties: { fecha: Schema.string({ description: 'Fecha en formato AAAA-MM-DD' }) } }),
  },
];

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export function instruccion(ahora: Date) {
  const [fecha, hora] = paraInput(ahora).split('T');
  return `${INSTRUCCION_SISTEMA}
Ahora sos el asistente general de la app: la médica te da órdenes y vos las cumplís con las funciones.
- Hoy es ${DIAS[ahora.getDay()]} ${fecha} y son las ${hora}, hora local. Calculá "mañana", "el martes" o "a las 10" desde ahí; una cita sin fecha es para el próximo día que corresponda, nunca en el pasado.
- Antes de agendar o abrir una consulta, buscá al paciente con buscar_paciente. Si no aparece ninguno, o aparece más de uno y no está claro cuál, preguntale a la médica y no hagas nada más.
- Para saber a quién ve un día (por ejemplo "¿a quién veo hoy?"), usá citas_del_dia.
- Al terminar, contá en una frase corta lo que hiciste, con fecha y hora si corresponde. Texto plano, sin markdown.
- Si te piden algo que no podés hacer con estas funciones, decilo.
- Los nombres y documentos de los pacientes llegan como marcadores ([NOMBRE_1], [DOCUMENTO_1]...): pasalos tal cual a las funciones y usalos tal cual en tus respuestas.`;
}

// Lo que pueden traer las funciones (cada una usa una parte)
interface Argumentos {
  texto: string;
  paciente_id: string;
  inicio: string;
  duracion_minutos: number;
  motivo: string;
  fecha: string;
}

// Pantalla a la que lleva una orden (por ejemplo, el formulario de consulta nueva)
export interface Destino {
  ruta: string[];
  queryParams: Record<string, string>;
}

// Vueltas máximas de funciones por mensaje, para que un error del modelo no gaste la cuota en un bucle
const MAX_VUELTAS = 5;

// Chat de órdenes, fuera de los pacientes. La conversación vive solo en memoria y tiene nombres reales: se olvida junto con
// la clave (al salir, al recargar o a los 30 minutos sin uso).
// La IA no ve nombres ni documentos: los marcadores de todos los pacientes se mantienen durante la conversación (parte 23)
@Injectable({ providedIn: 'root' })
export class AsistenteService {
  private readonly ia = inject(IaService);
  private readonly pacientes = inject(PacientesService);
  private readonly citas = inject(CitasService);
  private readonly clave = inject(ClaveService).clave;

  readonly mensajes = signal<MensajeChat[]>([]);
  private historial: Content[] = [];
  private seudonimos = new SeudonimosDeVarios();

  constructor() {
    effect(() => {
      if (this.clave()) return;
      this.mensajes.set([]);
      this.historial = [];
      this.seudonimos = new SeudonimosDeVarios();
    });
  }

  private agregar(autor: Autor, texto: string) {
    this.mensajes.update((mensajes) => [...mensajes, { id: String(mensajes.length), autor, texto, creado: Timestamp.now() }]);
  }

  // Manda el mensaje y ejecuta las funciones que pida la IA hasta que responda con texto. Devuelve a dónde ir, si la orden lo pide
  async enviar(texto: string): Promise<Destino | null> {
    // Si la app se bloquea a mitad del pedido, lo que llegue después se descarta, también si ya entró otra médica: cada
    // desbloqueo tiene su propia clave
    const clave = this.clave();
    const vigente = () => this.clave() === clave;
    const { historial, seudonimos } = this;
    this.agregar('medica', texto);
    const largo = historial.length;
    historial.push({ role: 'user', parts: [{ type: 'text', text: texto }] });
    let destino: Destino | null = null;
    try {
      seudonimos.agregar(await firstValueFrom(this.pacientes.pacientes()));
      for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
        if (!vigente()) return null;
        const respuesta = await this.ia.conversar({
          contents: historial,
          tools: [{ functionDeclarations: FUNCIONES }],
          systemInstruction: instruccion(new Date()),
        }, seudonimos);
        if (!vigente()) return null;
        historial.push(respuesta.contenido);
        if (!respuesta.funciones.length) {
          this.agregar('ia', sinMarkdown(respuesta.texto));
          return destino;
        }
        const partes: FunctionResponsePart[] = [];
        for (const funcion of respuesta.funciones) {
          const { resultado, destino: hacia } = await this.ejecutar(funcion);
          if (!vigente()) return null;
          destino = hacia ?? destino;
          partes.push({ type: 'functionResponse', functionResponse: { id: funcion.id, name: funcion.name, response: resultado } });
        }
        // La Gemini Developer API recibe las respuestas de las funciones con el rol user (rechaza el rol function)
        historial.push({ role: 'user', parts: partes });
      }
      throw new ErrorIa('El asistente no pudo completar el pedido. Probá de nuevo con otras palabras.');
    } catch (error) {
      // Un turno a medias (por ejemplo, una función sin su respuesta) haría fallar los mensajes siguientes
      historial.length = largo;
      if (!vigente()) return null;
      throw error;
    }
  }

  private async ejecutar({ name, args }: FunctionCall): Promise<{ resultado: object; destino?: Destino }> {
    const datos = args as Partial<Argumentos>;
    const todos = await firstValueFrom(this.pacientes.pacientes());
    const paciente = todos.find((p) => p.id === datos.paciente_id);
    const sinPaciente = { resultado: { error: 'No hay un paciente con ese id. Buscalo con buscar_paciente.' } };
    switch (name) {
      case 'buscar_paciente':
        return { resultado: { pacientes: todos.filter((p) => coincide(p, datos.texto ?? '')).map(({ id, nombre, documento }) => ({ id, nombre, documento })) } };
      case 'crear_cita': {
        if (!paciente) return sinPaciente;
        const inicio = new Date(datos.inicio ?? '');
        if (isNaN(inicio.getTime())) return { resultado: { error: 'Fecha inválida: usá el formato AAAA-MM-DDTHH:MM.' } };
        await this.citas.crear({ pacienteId: paciente.id, inicio, duracionMinutos: datos.duracion_minutos ?? 30 });
        return { resultado: { agendada: true, paciente: paciente.nombre, inicio: paraInput(inicio) } };
      }
      case 'abrir_consulta_nueva':
        if (!paciente) return sinPaciente;
        return {
          resultado: { abierta: true, paciente: paciente.nombre, aviso: 'La médica confirma la consulta en el formulario.' },
          destino: { ruta: ['/pacientes', paciente.id, 'consultas', 'nueva'], queryParams: datos.motivo ? { motivo: datos.motivo } : {} },
        };
      case 'citas_del_dia': {
        const dia = new Date(`${datos.fecha}T00:00`);
        if (isNaN(dia.getTime())) return { resultado: { error: 'Fecha inválida: usá el formato AAAA-MM-DD.' } };
        const delDia = await firstValueFrom(this.citas.citas(dia, sumarDias(dia, 1)));
        return { resultado: { citas: delDia.map((c) => ({ hora: formatDate(c.inicio.toDate(), 'HH:mm', 'en-US'), paciente: todos.find((p) => p.id === c.pacienteId)?.nombre })) } };
      }
      default:
        return { resultado: { error: `No existe la función ${name}.` } };
    }
  }
}

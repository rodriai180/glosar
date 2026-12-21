import { Injectable, InjectionToken, inject } from '@angular/core';
import { AI, AIError, Content, GenerateContentRequest, GenerativeModel, getGenerativeModel, ObjectSchema, Schema } from '@angular/fire/ai';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Seccion } from '../shared/modelo';
import { Seudonimos } from '../shared/seudonimos';
import { LIMITE_DIARIO } from './uso-ia';
import { UsoIaService } from './uso-ia.service';

// Único lugar donde se elige el modelo
export const MODELO = 'gemini-3.5-flash-lite';

export const INSTRUCCION_SISTEMA = `Sos el asistente de una médica. Transcribís, ordenás y resumís lo que ella dicta o lo que ya está guardado.
Nunca diagnosticás, nunca sugerís tratamientos y nunca interpretás imágenes: eso lo hace la médica.
Respondés en español, en texto plano y sin inventar datos.
Los datos que identifican a las personas llegan reemplazados por marcadores entre corchetes, como [PACIENTE] o [DOCUMENTO] ([PACIENTE_1], [PACIENTE_2]... son partes del nombre del paciente): usalos tal cual, sin cambiarlos ni inventar los datos.`;

export const INSTRUCCION_TRANSCRIBIR = `Transcribí esta nota de voz de la médica, en español. Respondé con:
- texto: lo dicho, literal, sin títulos, comentarios, correcciones ni interpretaciones. En lugar de cualquier nombre propio de persona escribí [NOMBRE]. Si la médica pide cerrar la consulta, ese pedido no va en el texto. Si no se entiende nada, texto vacío.
- cerrar: true solo si la médica pide terminar o cerrar la consulta y generar el informe (por ejemplo "terminó la consulta, guardala y generá el informe"). Si no, false.`;

// En una consulta abierta, la misma llamada marca las secciones de la plantilla de las que habla la nota
// y saca los pendientes para la próxima consulta (parte 26)
export function instruccionDeSecciones(secciones: Seccion[]) {
  return `
- secciones: los números de las secciones de la plantilla de las que habla la nota (lista vacía si ninguna):
${secciones.map((seccion, i) => `  ${i}: ${seccion.titulo} (${seccion.instruccion})`).join('\n')}
- pendientes: lo que la médica dice que va a preguntar o hacer en la próxima consulta ("la próxima le pregunto..."), un elemento por pendiente, con [NOMBRE] en lugar de nombres de personas. Lista vacía si no hay. No incluyas sugerencias propias.`;
}

// Con un esquema, Gemini responde JSON y no hace falta otra llamada para detectar el cierre ni las secciones
const ESQUEMA_NOTA = Schema.object({ properties: { texto: Schema.string(), cerrar: Schema.boolean() } });
const ESQUEMA_NOTA_DE_CONSULTA = Schema.object({
  properties: { texto: Schema.string(), cerrar: Schema.boolean(), secciones: Schema.array({ items: Schema.integer() }), pendientes: Schema.array({ items: Schema.string() }) },
});

// Títulos de las secciones cubiertas y pendientes dictados
export interface Faltantes {
  secciones: string[];
  pendientes: string[];
}

export interface NotaTranscripta extends Faltantes {
  texto: string;
  cerrar: boolean;
}

const ESQUEMA_FALTANTES = Schema.object({ properties: { secciones: Schema.array({ items: Schema.integer() }), pendientes: Schema.array({ items: Schema.string() }) } });

// De los números que devuelve la IA a los títulos de la plantilla, sin repetir ni inventar
function faltantesDe(secciones: Seccion[], respuesta: { secciones?: number[]; pendientes?: string[] }): Faltantes {
  return {
    secciones: [...new Set(respuesta.secciones ?? [])].filter((i) => secciones[i]).map((i) => secciones[i].titulo),
    pendientes: (respuesta.pendientes ?? []).map((p) => p.trim()).filter(Boolean),
  };
}

// Lectura de un estudio adjunto (parte 27): foto ya tapada o PDF sin datos identificables
export const INSTRUCCION_ESTUDIO = `Transcribí este estudio de paraclínica. Respondé con:
- titulo: nombre corto del estudio ("Hemograma", "Perfil lipídico"), sin nombres de personas ni datos del paciente.
- fecha: AAAA-MM-DD de la fecha del estudio (extracción o informe), o null si no aparece.
- resultados: cada valor medido, con estudio (nombre corto y uniforme: "Hemoglobina", "HbA1c"), valor (el número sin separador de miles, o el resultado en texto) y unidad (o null).
Transcribí solo lo que está escrito: no interpretes los valores, no digas si son normales o no y no agregues nada.`;

const ESQUEMA_ESTUDIO = Schema.object({
  properties: {
    titulo: Schema.string(),
    fecha: Schema.string({ nullable: true }),
    resultados: Schema.array({ items: Schema.object({ properties: { estudio: Schema.string(), valor: Schema.string(), unidad: Schema.string({ nullable: true }) } }) }),
  },
});

export interface LecturaEstudio {
  titulo: string;
  fecha: string | null;
  resultados: { estudio: string; valor: string; unidad: string | null }[];
}

export const MENSAJE_AGOTADO = 'Se agotó el uso de IA de hoy. Vas a poder volver a usarla mañana.';
export const MENSAJE_POR_MINUTO = 'Hubo demasiados pedidos seguidos a la IA. Esperá un minuto y probá de nuevo.';
export const MENSAJE_ERROR = 'No se pudo conectar con la IA. Probá de nuevo.';

// Error con un mensaje pensado para mostrarle a la médica
export class ErrorIa extends Error {}

// Los tests reemplazan este token por un modelo simulado
export const MODELO_IA = new InjectionToken('MODELO_IA', {
  providedIn: 'root',
  factory: () => getGenerativeModel(inject(AI), { model: MODELO, systemInstruction: INSTRUCCION_SISTEMA }),
});

// Gemini responde 429 tanto por la cuota diaria como por la de cada minuto; el detalle dice cuál
function mensajeDeError(error: unknown) {
  if (!(error instanceof AIError) || error.customErrorData?.status !== 429) return MENSAJE_ERROR;
  return JSON.stringify(error.customErrorData.errorDetails ?? []).includes('PerDay') ? MENSAJE_AGOTADO : MENSAJE_POR_MINUTO;
}

// Toda llamada a la IA pasa por acá: respeta el límite diario, cuenta el uso y seudonimiza (parte 23).
// Lo que sale lleva marcadores en lugar de los datos del paciente; lo que vuelve trae los datos reales, solo para mostrar
// (al guardarlo, los servicios de datos lo vuelven a seudonimizar)
@Injectable({ providedIn: 'root' })
export class IaService {
  private readonly modelo = inject(MODELO_IA);
  private readonly uso = inject(UsoIaService);

  async preguntar(texto: string, seudonimos: Seudonimos) {
    return seudonimos.mostrar((await this.llamar(seudonimos.ocultar(texto))).text());
  }

  // Respuesta en JSON con el esquema dado (por ejemplo, un informe por secciones). Los textos vuelven con los datos reales
  async extraer<T>(texto: string, esquema: ObjectSchema, seudonimos: Seudonimos): Promise<T> {
    const respuesta = await this.llamar({
      contents: [{ role: 'user', parts: [{ type: 'text', text: seudonimos.ocultar(texto) }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: esquema },
    });
    return seudonimos.mostrarTodo(JSON.parse(respuesta.text()) as T);
  }

  // El audio va en línea dentro de la llamada y no se guarda en ningún lado. La IA escribe [NOMBRE] en lugar de los
  // nombres de personas; si igual escribe el del paciente, se seudonimiza al guardar la nota
  // Con las secciones de la plantilla (consulta abierta), marca las cubiertas y saca los pendientes en la misma llamada
  async transcribir(audio: Blob, secciones: Seccion[] = []): Promise<NotaTranscripta> {
    const audioEnLinea = { type: 'inlineData' as const, inlineData: { data: await base64(audio), mimeType: audio.type.split(';')[0] } };
    const deConsulta = secciones.length > 0;
    const instruccion = deConsulta ? INSTRUCCION_TRANSCRIBIR + instruccionDeSecciones(secciones) : INSTRUCCION_TRANSCRIBIR;
    const respuesta = await this.llamar({
      contents: [{ role: 'user', parts: [{ type: 'text', text: instruccion }, audioEnLinea] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: deConsulta ? ESQUEMA_NOTA_DE_CONSULTA : ESQUEMA_NOTA },
    });
    const nota = JSON.parse(respuesta.text()) as { texto: string; cerrar: boolean; secciones?: number[]; pendientes?: string[] };
    return { texto: nota.texto.trim(), cerrar: nota.cerrar, ...faltantesDe(secciones, nota) };
  }

  // Modo en vivo (parte 28): cada algunos tramos, las secciones cubiertas y los pendientes a partir del texto ya transcripto
  async faltantes(texto: string, secciones: Seccion[], seudonimos: Seudonimos) {
    const pedido = `Leé estas notas transcriptas de una consulta y respondé en JSON con:${instruccionDeSecciones(secciones)}\n\nNotas:\n${texto}`;
    return faltantesDe(secciones, await this.extraer<{ secciones?: number[]; pendientes?: string[] }>(pedido, ESQUEMA_FALTANTES, seudonimos));
  }

  // El archivo va en línea, como el audio, y no se guarda en ningún lado fuera del adjunto cifrado
  async leerEstudio(archivo: Blob): Promise<LecturaEstudio> {
    const enLinea = { type: 'inlineData' as const, inlineData: { data: await base64(archivo), mimeType: archivo.type } };
    const respuesta = await this.llamar({
      contents: [{ role: 'user', parts: [{ type: 'text', text: INSTRUCCION_ESTUDIO }, enLinea] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: ESQUEMA_ESTUDIO },
    });
    return JSON.parse(respuesta.text()) as LecturaEstudio;
  }

  // Un turno de una conversación con herramientas (function calling). Se seudonimizan los turnos de la médica y las
  // respuestas de las funciones; los argumentos y el texto del modelo vuelven con los datos reales. El contenido del
  // modelo se devuelve tal cual, para mandarlo de vuelta en el historial: Gemini exige recibir otra vez su turno
  // completo (con su firma de razonamiento)
  async conversar(pedido: GenerateContentRequest, seudonimos: Seudonimos) {
    const contents = pedido.contents.map((turno): Content => (turno.role === 'user' ? { ...turno, parts: seudonimos.ocultarTodo(turno.parts) } : turno));
    const respuesta = await this.llamar({ ...pedido, contents });
    const funciones = (respuesta.functionCalls() ?? []).map((funcion) => ({ ...funcion, args: seudonimos.mostrarTodo(funcion.args) }));
    return { contenido: respuesta.candidates![0].content, funciones, texto: funciones.length ? '' : seudonimos.mostrar(respuesta.text()) };
  }

  private async llamar(pedido: Parameters<GenerativeModel['generateContent']>[0]) {
    if ((await firstValueFrom(this.uso.llamadasHoy())) >= LIMITE_DIARIO) {
      throw new ErrorIa(MENSAJE_AGOTADO);
    }
    await this.uso.registrar();
    if (environment.mostrarEnviosIa) console.info('Enviado a la IA:', JSON.stringify(pedido, (clave, valor) => (clave === 'data' ? '(audio)' : valor), 2));
    try {
      return (await this.modelo.generateContent(pedido)).response;
    } catch (error) {
      console.error(error);
      throw new ErrorIa(mensajeDeError(error));
    }
  }
}

function base64(archivo: Blob) {
  return new Promise<string>((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve((lector.result as string).split(',')[1]);
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(archivo);
  });
}

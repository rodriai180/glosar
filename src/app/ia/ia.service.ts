import { Injectable, InjectionToken, inject } from '@angular/core';
import { AI, AIError, GenerateContentRequest, GenerativeModel, getGenerativeModel, Schema } from '@angular/fire/ai';
import { firstValueFrom } from 'rxjs';
import { LIMITE_DIARIO } from './uso-ia';
import { UsoIaService } from './uso-ia.service';

// Único lugar donde se elige el modelo
export const MODELO = 'gemini-3.5-flash-lite';

export const INSTRUCCION_SISTEMA = `Sos el asistente de una médica. Transcribís, ordenás y resumís lo que ella dicta o lo que ya está guardado.
Nunca diagnosticás, nunca sugerís tratamientos y nunca interpretás imágenes: eso lo hace la médica.
Respondés en español, en texto plano y sin inventar datos.`;

export const INSTRUCCION_TRANSCRIBIR = `Transcribí esta nota de voz de la médica, en español. Respondé con:
- texto: lo dicho, literal, sin títulos, comentarios, correcciones ni interpretaciones. Si la médica pide cerrar la consulta, ese pedido no va en el texto. Si no se entiende nada, texto vacío.
- cerrar: true solo si la médica pide terminar o cerrar la consulta y generar el informe (por ejemplo "terminó la consulta, guardala y generá el informe"). Si no, false.`;

// Con un esquema, Gemini responde JSON y no hace falta otra llamada para detectar el cierre
const ESQUEMA_NOTA = Schema.object({ properties: { texto: Schema.string(), cerrar: Schema.boolean() } });

export interface NotaTranscripta {
  texto: string;
  cerrar: boolean;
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

// Toda llamada a la IA pasa por acá: respeta el límite diario y cuenta el uso
@Injectable({ providedIn: 'root' })
export class IaService {
  private readonly modelo = inject(MODELO_IA);
  private readonly uso = inject(UsoIaService);

  preguntar(texto: string) {
    return this.generar(texto);
  }

  // El audio va en línea dentro de la llamada y no se guarda en ningún lado
  async transcribir(audio: Blob): Promise<NotaTranscripta> {
    const audioEnLinea = { type: 'inlineData' as const, inlineData: { data: await base64(audio), mimeType: audio.type.split(';')[0] } };
    const respuesta = await this.generar({
      contents: [{ role: 'user', parts: [{ type: 'text', text: INSTRUCCION_TRANSCRIBIR }, audioEnLinea] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: ESQUEMA_NOTA },
    });
    const { texto, cerrar } = JSON.parse(respuesta) as NotaTranscripta;
    return { texto: texto.trim(), cerrar };
  }

  // Un turno de una conversación con herramientas (function calling). El contenido del modelo se devuelve tal cual,
  // para mandarlo de vuelta en el historial: Gemini exige recibir otra vez su turno completo (con su firma de razonamiento)
  async conversar(pedido: GenerateContentRequest) {
    const respuesta = await this.llamar(pedido);
    const funciones = respuesta.functionCalls() ?? [];
    return { contenido: respuesta.candidates![0].content, funciones, texto: funciones.length ? '' : respuesta.text() };
  }

  private async generar(pedido: Parameters<GenerativeModel['generateContent']>[0]) {
    return (await this.llamar(pedido)).text();
  }

  private async llamar(pedido: Parameters<GenerativeModel['generateContent']>[0]) {
    if ((await firstValueFrom(this.uso.llamadasHoy())) >= LIMITE_DIARIO) {
      throw new ErrorIa(MENSAJE_AGOTADO);
    }
    await this.uso.registrar();
    try {
      return (await this.modelo.generateContent(pedido)).response;
    } catch (error) {
      console.error(error);
      throw new ErrorIa(mensajeDeError(error));
    }
  }
}

function base64(audio: Blob) {
  return new Promise<string>((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve((lector.result as string).split(',')[1]);
    lector.onerror = () => reject(lector.error);
    lector.readAsDataURL(audio);
  });
}

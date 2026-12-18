import { Injectable, InjectionToken, inject } from '@angular/core';
import { AI, getGenerativeModel } from '@angular/fire/ai';

// Único lugar donde se elige el modelo
export const MODELO = 'gemini-3.5-flash-lite';

export const INSTRUCCION_SISTEMA = `Sos el asistente de una médica. Transcribís, ordenás y resumís lo que ella dicta o lo que ya está guardado.
Nunca diagnosticás, nunca sugerís tratamientos y nunca interpretás imágenes: eso lo hace la médica.
Respondés en español, en texto plano y sin inventar datos.`;

// Los tests reemplazan este token por un modelo simulado
export const MODELO_IA = new InjectionToken('MODELO_IA', {
  providedIn: 'root',
  factory: () => getGenerativeModel(inject(AI), { model: MODELO, systemInstruction: INSTRUCCION_SISTEMA }),
});

// Toda llamada a la IA pasa por acá
@Injectable({ providedIn: 'root' })
export class IaService {
  private readonly modelo = inject(MODELO_IA);

  async preguntar(texto: string) {
    const resultado = await this.modelo.generateContent(texto);
    return resultado.response.text();
  }
}

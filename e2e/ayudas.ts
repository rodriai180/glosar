// Lo que comparten las pruebas de usabilidad: desbloqueo, IA simulada y micrófono falso
import type { Page } from '@playwright/test';

const FRASE = 'frase de prueba de glosar'; // la del seed (scripts/AGENTS.md)

// Servicios reales de Google que la app usa en desarrollo: un test nunca llama a la IA ni toca el App Check de producción.
// Se bloquean, y los errores de consola que deja ese bloqueo no son de la app.
export const EXTERNOS =
  /firebasevertexai\.googleapis\.com|generativelanguage\.googleapis\.com|firebaseappcheck\.googleapis\.com/;

type Parte = Record<string, unknown>;
export interface PedidoIa {
  contents: { role: string; parts: Parte[] }[];
  tools?: unknown;
}

// La IA simulada: responde con la forma de una respuesta de Gemini, siempre lo mismo o según el pedido. Se registra después
// de bloquear EXTERNOS, así gana sobre el bloqueo. Nunca se llama a la IA real
export async function simularIa(page: Page, respuesta: string | ((pedido: PedidoIa) => Parte)) {
  await page.route(/:generateContent/, (r) => {
    const parte = typeof respuesta === 'string' ? { text: respuesta } : respuesta(r.request().postDataJSON());
    return r.fulfill({ json: { candidates: [{ content: { role: 'model', parts: [parte] }, finishReason: 'STOP', index: 0 }] } });
  });
}

// Un micrófono que graba siempre lo mismo, sin pedir permiso
export async function microfonoFalso(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    class GrabadorFalso {
      mimeType = 'audio/webm';
      ondataavailable?: (evento: { data: Blob }) => void;
      onstop?: () => void;
      constructor(readonly stream: MediaStream) {}
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(['audio']) });
        this.onstop?.();
      }
    }
    Object.assign(window, { MediaRecorder: GrabadorFalso });
  });
}

// La sesión ya viene de e2e/sesion.setup.ts; la clave vive en memoria, así que cada carga de página pide la frase
export async function desbloquear(page: Page) {
  await page.waitForURL(/\/desbloquear/);
  await page.getByLabel('Frase secreta').fill(FRASE);
  await page.getByRole('button', { name: 'Desbloquear', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/desbloquear'));
}

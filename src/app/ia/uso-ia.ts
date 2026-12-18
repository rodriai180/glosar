// Límite diario de llamadas a la IA. Por ahora 500, hasta confirmar la cuota diaria (RPD) del proyecto en AI Studio
export const LIMITE_DIARIO = 500;

// A partir de esta proporción del límite se avisa que queda poco
export const UMBRAL_AVISO = 0.8;

// Fecha AAAA-MM-DD en hora del Pacífico: la cuota de Gemini se reinicia a esa medianoche
export function fechaPacifico(momento = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(momento);
}

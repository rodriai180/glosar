import { CanDeactivateFn } from '@angular/router';

export const MENSAJE_SALIR_GRABANDO = 'Hay una grabación sin guardar. Si salís ahora, se pierde. ¿Salir igual?';

// Salir de la consulta mientras graba (nota de voz o modo en vivo) pregunta antes: lo grabado se perdería.
// Aparte de consulta.ts para que la ruta no cargue la consulta antes de entrar
export const sinGrabacionEnCurso: CanDeactivateFn<{ grabando(): boolean }> = (pagina) =>
  !pagina.grabando() || confirm(MENSAJE_SALIR_GRABANDO);

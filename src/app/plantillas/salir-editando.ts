import { CanDeactivateFn } from '@angular/router';

export const MENSAJE_SALIR_EDITANDO = 'Hay cambios sin guardar en la plantilla. Si salís ahora, se pierden. ¿Salir igual?';

// Aparte de editar-plantilla.ts para que la ruta no la cargue antes de entrar
export const sinCambiosPendientes: CanDeactivateFn<{ conCambios(): boolean }> = (pagina) => !pagina.conCambios() || confirm(MENSAJE_SALIR_EDITANDO);

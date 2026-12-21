import { EnvironmentInjector, runInInjectionContext } from '@angular/core';

// @angular/fire espera las llamadas dentro de un contexto de inyección; si no, avisa y no registra la tarea pendiente
export function enContexto<T>(injector: EnvironmentInjector, fn: () => T): T {
  return runInInjectionContext(injector, fn);
}

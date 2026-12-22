import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ClaveService } from '../cifrado/clave.service';
import { SesionService } from './sesion.service';

// Sin sesión lleva al login; con sesión de una cuenta no habilitada, a "Sin acceso"
export const conSesion: CanActivateFn = async () => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  const usuario = await firstValueFrom(sesion.usuario$);
  if (!usuario) return router.parseUrl('/login');
  return (await sesion.estaHabilitado(usuario)) ? true : router.parseUrl('/sin-acceso');
};

// Con sesión, el login lleva al inicio
export const sinSesion: CanActivateFn = async () => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  return (await firstValueFrom(sesion.usuario$)) ? router.parseUrl('/') : true;
};

// Sin la clave de datos en memoria no se puede leer ningún paciente: primero hay que desbloquear.
// Provisorio: si la médica todavía no creó su frase (Configuración), la app se abre sola
export const conClave: CanActivateChildFn = async (_ruta, estado) => {
  const clave = inject(ClaveService);
  const router = inject(Router);
  if (clave.clave() || (await clave.abrirSinFrase())) return true;
  return router.createUrlTree(['/desbloquear'], { queryParams: { volver: estado.url } });
};

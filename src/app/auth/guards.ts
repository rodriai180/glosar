import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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

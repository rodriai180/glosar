import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs';
import { SesionService } from './sesion.service';

// Sin sesión, cualquier ruta protegida lleva al login
export const conSesion: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SesionService).usuario$.pipe(
    take(1),
    map((usuario) => (usuario ? true : router.parseUrl('/login'))),
  );
};

// Con sesión, el login lleva al inicio
export const sinSesion: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SesionService).usuario$.pipe(
    take(1),
    map((usuario) => (usuario ? router.parseUrl('/') : true)),
  );
};

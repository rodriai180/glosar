import { Routes } from '@angular/router';
import { conSesion, sinSesion } from './auth/guards';

export const routes: Routes = [
  { path: 'login', canActivate: [sinSesion], loadComponent: () => import('./auth/login').then((m) => m.Login) },
  { path: 'sin-acceso', loadComponent: () => import('./auth/sin-acceso').then((m) => m.SinAcceso) },
  {
    path: '',
    canActivate: [conSesion],
    loadComponent: () => import('./pacientes/lista-pacientes').then((m) => m.ListaPacientes),
  },
  { path: '**', redirectTo: '' },
];

import { Routes } from '@angular/router';
import { conSesion, sinSesion } from './auth/guards';

export const routes: Routes = [
  { path: 'login', canActivate: [sinSesion], loadComponent: () => import('./auth/login').then((m) => m.Login) },
  { path: 'sin-acceso', loadComponent: () => import('./auth/sin-acceso').then((m) => m.SinAcceso) },
  {
    path: '',
    canActivate: [conSesion],
    children: [
      { path: '', loadComponent: () => import('./pacientes/lista-pacientes').then((m) => m.ListaPacientes) },
      { path: 'pacientes/nuevo', loadComponent: () => import('./pacientes/nuevo-paciente').then((m) => m.NuevoPaciente) },
      { path: 'pacientes/:pacienteId', loadComponent: () => import('./pacientes/paciente').then((m) => m.PaginaPaciente) },
      {
        path: 'pacientes/:pacienteId/consultas/nueva',
        loadComponent: () => import('./consultas/nueva-consulta').then((m) => m.NuevaConsulta),
      },
      // Temporal: prueba de conexión con la IA (Parte 8)
      { path: 'prueba-ia', loadComponent: () => import('./ia/prueba-ia').then((m) => m.PruebaIa) },
      {
        path: 'pacientes/:pacienteId/consultas/:consultaId',
        loadComponent: () => import('./consultas/consulta').then((m) => m.PaginaConsulta),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

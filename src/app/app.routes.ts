import { Routes } from '@angular/router';
import { conClave, conSesion, sinSesion } from './auth/guards';
import { sinGrabacionEnCurso } from './consultas/salir-grabando';
import { sinCambiosPendientes } from './plantillas/salir-editando';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [sinSesion],
    loadComponent: () => import('./auth/login').then((m) => m.Login),
  },
  { path: 'sin-acceso', loadComponent: () => import('./auth/sin-acceso').then((m) => m.SinAcceso) },
  {
    path: '',
    canActivate: [conSesion],
    children: [
      {
        path: 'desbloquear',
        loadComponent: () => import('./cifrado/desbloqueo').then((m) => m.Desbloqueo),
      },
      {
        path: '',
        canActivateChild: [conClave],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./pacientes/lista-pacientes').then((m) => m.ListaPacientes),
          },
          {
            path: 'pacientes/nuevo',
            loadComponent: () => import('./pacientes/nuevo-paciente').then((m) => m.NuevoPaciente),
          },
          {
            path: 'asistente',
            loadComponent: () => import('./asistente/asistente').then((m) => m.Asistente),
          },
          {
            path: 'agenda',
            loadComponent: () => import('./calendario/agenda').then((m) => m.Agenda),
          },
          {
            path: 'registro',
            loadComponent: () => import('./registro/registro').then((m) => m.Registro),
          },
          {
            path: 'guias',
            loadComponent: () => import('./guias/biblioteca').then((m) => m.Biblioteca),
          },
          {
            path: 'configuracion',
            loadComponent: () => import('./cifrado/configuracion').then((m) => m.Configuracion),
          },
          {
            path: 'importar',
            loadComponent: () =>
              import('./importar-exportar/importar-paciente').then((m) => m.ImportarPaciente),
          },
          {
            path: 'pacientes/:pacienteId',
            loadComponent: () => import('./pacientes/paciente').then((m) => m.PaginaPaciente),
          },
          {
            path: 'pacientes/:pacienteId/consultas/nueva',
            loadComponent: () => import('./consultas/nueva-consulta').then((m) => m.NuevaConsulta),
          },
          {
            path: 'plantillas',
            loadComponent: () =>
              import('./plantillas/lista-plantillas').then((m) => m.ListaPlantillas),
          },
          {
            path: 'plantillas/nueva',
            canDeactivate: [sinCambiosPendientes],
            loadComponent: () =>
              import('./plantillas/editar-plantilla').then((m) => m.EditarPlantilla),
          },
          {
            path: 'plantillas/:plantillaId',
            canDeactivate: [sinCambiosPendientes],
            loadComponent: () =>
              import('./plantillas/editar-plantilla').then((m) => m.EditarPlantilla),
          },
          // Temporal: prueba de conexión con la IA (Parte 8)
          {
            path: 'prueba-ia',
            loadComponent: () => import('./ia/prueba-ia').then((m) => m.PruebaIa),
          },
          {
            path: 'pacientes/:pacienteId/consultas/:consultaId',
            loadComponent: () => import('./consultas/consulta').then((m) => m.PaginaConsulta),
            canDeactivate: [sinGrabacionEnCurso],
          },
          {
            path: 'pacientes/:pacienteId/consultas/:consultaId/cerrar',
            loadComponent: () =>
              import('./consultas/cerrar-consulta').then((m) => m.CerrarConsulta),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];

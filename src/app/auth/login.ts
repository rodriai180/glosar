import { Component, inject, signal } from '@angular/core';
import { conOcupado } from '../shared/accion';
import { SesionService } from './sesion.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly sesion = inject(SesionService);

  protected readonly ingresando = signal(false);
  protected readonly error = signal('');

  protected ingresar() {
    return conOcupado(
      this.ingresando,
      this.error,
      () => this.sesion.iniciarSesion(),
      // Cerrar la ventana de Google no es un error para la médica
      (e) => ((e as { code?: string }).code === 'auth/popup-closed-by-user' ? null : 'No se pudo iniciar sesión. Probá de nuevo.'),
    );
  }
}

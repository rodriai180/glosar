import { Component, inject, signal } from '@angular/core';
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

  protected async ingresar() {
    this.ingresando.set(true);
    this.error.set('');
    try {
      await this.sesion.iniciarSesion();
    } catch (e) {
      // Cerrar la ventana de Google no es un error para la médica
      if ((e as { code?: string }).code !== 'auth/popup-closed-by-user') {
        this.error.set('No se pudo iniciar sesión. Probá de nuevo.');
      }
    } finally {
      this.ingresando.set(false);
    }
  }
}

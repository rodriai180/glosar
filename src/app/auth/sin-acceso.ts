import { Component, inject } from '@angular/core';
import { SesionService } from './sesion.service';

// Cuenta de Google que inició sesión pero no está habilitada en medicos/{email}
@Component({
  selector: 'app-sin-acceso',
  template: `
    <main class="pagina angosta">
      <h1>Sin acceso</h1>
      <p class="secundario">Tu cuenta no está habilitada para usar Glosar. Si creés que es un error, pedí que la habiliten.</p>
      @if (sesion.usuario()) {
        <button class="boton-secundario" type="button" (click)="sesion.cerrarSesion()">Entrar con otra cuenta</button>
      }
    </main>
  `,
})
export class SinAcceso {
  protected readonly sesion = inject(SesionService);
}

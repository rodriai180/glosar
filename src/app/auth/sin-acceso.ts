import { Component } from '@angular/core';

// Cuenta de Google que inició sesión pero no está habilitada en medicos/{email}
@Component({
  selector: 'app-sin-acceso',
  template: `
    <main class="pagina">
      <h1>Sin acceso</h1>
      <p class="secundario">Tu cuenta no está habilitada para usar Glosar. Si creés que es un error, pedí que la habiliten.</p>
    </main>
  `,
})
export class SinAcceso {}

import { Component } from '@angular/core';

// Cuenta de Google que inició sesión pero no está habilitada en medicos/{email}
@Component({
  selector: 'app-sin-acceso',
  template: `
    <main>
      <h1>Sin acceso</h1>
      <p>Tu cuenta no está habilitada para usar Glosar. Si creés que es un error, pedí que la habiliten.</p>
    </main>
  `,
  styles: `
    main {
      padding: 1.5rem 1rem;
    }
    p {
      color: var(--color-gray-text);
    }
  `,
})
export class SinAcceso {}

import { Component } from '@angular/core';

// Pantalla de inicio. La lista real de pacientes llega en la parte 6.
@Component({
  selector: 'app-lista-pacientes',
  template: `<main><h1>Pacientes</h1></main>`,
  styles: `
    main {
      padding: 1.5rem 1rem;
    }
  `,
})
export class ListaPacientes {}

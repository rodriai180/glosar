import { Component, input, output } from '@angular/core';

// El código de recuperación recién creado: se muestra una sola vez, para que la médica lo guarde
@Component({
  selector: 'app-codigo-recuperacion',
  template: `
    <h1>Tu código de recuperación</h1>
    <p>
      Guardalo en papel, fuera del celular. Sirve una sola vez, si te olvidás de la frase. Si
      perdés la frase y el código, los datos de tus pacientes no se pueden recuperar.
    </p>
    <p class="codigo">{{ codigo() }}</p>
    <div class="formulario">
      <button class="boton-secundario" type="button" (click)="imprimir()">Imprimir</button>
      <button class="boton" type="button" (click)="listo.emit()">Ya lo guardé</button>
    </div>
  `,
  styles: `
    .codigo {
      font-family: monospace;
      font-size: 1.4rem;
      letter-spacing: 0.05em;
      text-align: center;
      padding: 1rem;
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
  `,
})
export class CodigoRecuperacion {
  readonly codigo = input.required<string>();
  readonly listo = output();

  protected imprimir() {
    window.print();
  }
}

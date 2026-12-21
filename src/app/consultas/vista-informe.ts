import { Component, computed, input } from '@angular/core';
import { Informe } from '../shared/modelo';
import { seccionesDe, valorComoTexto } from './secciones';

// Un informe confirmado, por secciones. Los de la v1 se ven como una sección de texto
@Component({
  selector: 'app-vista-informe',
  template: `
    <p class="secundario">Informe ({{ informe().plantillaNombre }})</p>
    @for (seccion of secciones(); track $index) {
      <section>
        @if (secciones().length > 1) {
          <h3>{{ seccion.titulo }}</h3>
        }
        @for (campo of seccion.campos; track $index) {
          <p class="texto">
            @if (campo.conNombre) {
              <span class="secundario">{{ campo.nombre }}: </span>
            }
            {{ campo.texto }}
          </p>
        } @empty {
          <p class="secundario">Sin datos</p>
        }
      </section>
    }
  `,
  styles: `
    h3 {
      margin: 0.75rem 0 0.25rem;
      font-size: 1rem;
    }
    p {
      margin: 0.25rem 0;
    }
    .texto {
      white-space: pre-wrap;
    }
  `,
})
export class VistaInforme {
  readonly informe = input.required<Informe>();

  // Cada campo ya en texto; los vacíos no se muestran, y una sección sin nada dice "Sin datos"
  protected readonly secciones = computed(() =>
    seccionesDe(this.informe()).map((seccion) => {
      const unico = seccion.campos.length === 1 && seccion.campos[0].nombre === seccion.titulo;
      const campos = seccion.campos.map((campo) => ({ nombre: campo.nombre, texto: valorComoTexto(campo), conNombre: !unico })).filter((c) => c.texto);
      return { titulo: seccion.titulo, campos };
    }),
  );
}

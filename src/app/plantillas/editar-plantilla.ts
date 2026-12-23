import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { Router, RouterLink } from '@angular/router';
import { conOcupado } from '../shared/accion';
import { Campo, Escala, Seccion, TIPOS_HISTORIA } from '../shared/modelo';
import { NoCargo } from '../shared/no-cargo';
import { Volver } from '../shared/volver';
import { ESCALAS } from './escalas';
import { DatosPlantilla, esDeTipo, PlantillasService } from './plantillas.service';
import { PLANTILLA_SIN_TIPO, PLANTILLAS_DE_TIPO, PlantillaInforme } from './tipos';

const copia = ({ nombre, tipoHistoria, secciones }: PlantillaInforme): DatosPlantilla => structuredClone({ nombre, tipoHistoria, secciones });

// Lo que se guarda: sin espacios de más, y la escala solo en los campos de tipo escala
function limpia({ nombre, tipoHistoria, secciones }: DatosPlantilla): DatosPlantilla {
  const campo = ({ nombre, tipo, escala }: Campo): Campo => (tipo === 'escala' ? { nombre: nombre.trim(), tipo, escala: escala ?? 'lawton' } : { nombre: nombre.trim(), tipo });
  const seccion = (s: Seccion): Seccion => ({ titulo: s.titulo.trim(), instruccion: s.instruccion.trim(), campos: s.campos.map(campo) });
  return { nombre: nombre.trim(), tipoHistoria, secciones: secciones.map(seccion) };
}

// Crear o editar una plantilla propia, por secciones. Las de los tipos de historia solo se ven y se pueden copiar.
// Sin id es una plantilla nueva (/plantillas/nueva), que empieza como copia de ?desde= o de la de Medicina interna
@Component({
  selector: 'app-editar-plantilla',
  imports: [FormsModule, NoCargo, RouterLink, Volver],
  host: { '(window:beforeunload)': 'conCambios() && $event.preventDefault()' },
  template: `
    <main class="pagina">
      <app-volver a="/plantillas" texto="Volver a plantillas" />
      <h1>{{ nueva() ? 'Nueva plantilla' : (guardada()?.nombre ?? 'Plantilla') }}</h1>
      @if (deTipo()) {
        <p class="secundario">Esta plantilla viene con la app y no se edita. Para cambiarla, hacé una copia.</p>
        <p><a class="boton" routerLink="/plantillas/nueva" [queryParams]="{ desde: plantillaId() }">Hacer una copia</a></p>
      }
      @if (plantilla.error()) {
        <app-no-cargo texto="No se pudo cargar la plantilla." [cargando]="plantilla.isLoading()" (reintentar)="plantilla.reload()" />
      }
      <form [hidden]="plantilla.error()" class="formulario" #formulario="ngForm" (ngSubmit)="guardar()">
        <fieldset [disabled]="deTipo()">
          <label>Nombre <input name="nombre" [(ngModel)]="datos().nombre" required autocomplete="off" /></label>
          <label>
            Tipo de historia
            <select name="tipoHistoria" [(ngModel)]="datos().tipoHistoria">
              <option [ngValue]="null">Cualquiera</option>
              @for (tipo of tipos; track tipo) {
                <option [ngValue]="tipo">{{ tipo }}</option>
              }
            </select>
          </label>
          @for (seccion of datos().secciones; track seccion; let i = $index) {
            <fieldset class="seccion">
              <legend>Sección {{ i + 1 }}</legend>
              <label>Título <input [name]="'titulo-' + i" [(ngModel)]="seccion.titulo" required /></label>
              <label>Qué tiene que buscar la IA <textarea [name]="'instruccion-' + i" rows="2" [(ngModel)]="seccion.instruccion"></textarea></label>
              @for (campo of seccion.campos; track campo; let j = $index) {
                <div class="campo">
                  <input [name]="'campo-' + i + '-' + j" [(ngModel)]="campo.nombre" required placeholder="Nombre del campo" aria-label="Nombre del campo" />
                  <select [name]="'tipo-' + i + '-' + j" [ngModel]="campo.tipo" (ngModelChange)="cambiarTipo(campo, $event)" aria-label="Tipo de campo">
                    <option value="texto">Texto</option>
                    <option value="lista">Lista</option>
                    <option value="escala">Escala</option>
                  </select>
                  @if (campo.tipo === 'escala') {
                    <select [name]="'escala-' + i + '-' + j" [(ngModel)]="campo.escala" aria-label="Escala">
                      @for (escala of escalas; track escala.id) {
                        <option [value]="escala.id">{{ escala.nombre }}</option>
                      }
                    </select>
                  }
                  @if (!deTipo()) {
                    <button class="boton-secundario" type="button" (click)="quitar(seccion.campos, j)">Quitar</button>
                  }
                </div>
              }
              @if (!deTipo()) {
                <p class="secundario">Sin campos, la sección es un solo texto.</p>
                <div class="acciones">
                  <button class="boton-secundario" type="button" (click)="agregarCampo(seccion)">Agregar campo</button>
                  <button class="boton-secundario" type="button" (click)="quitar(datos().secciones, i)">Quitar sección</button>
                </div>
              }
            </fieldset>
          }
          @if (!deTipo()) {
            <button class="boton-secundario" type="button" (click)="agregarSeccion()">Agregar sección</button>
          }
        </fieldset>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (!deTipo()) {
          <button class="boton" type="submit" [disabled]="formulario.invalid || !datos().secciones.length || ocupado()">Guardar</button>
        }
        @if (!nueva() && tipoGuardado(); as tipo) {
          @if (propuesta()) {
            <p class="secundario" role="status">Se propone al abrir consultas de {{ tipo }}.</p>
          } @else {
            <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="proponer(tipo)">Proponer para {{ tipo }}</button>
          }
        }
        @if (!nueva() && !deTipo()) {
          <button class="boton-secundario" type="button" [disabled]="ocupado()" (click)="borrar()">Borrar plantilla</button>
        }
      </form>
    </main>
  `,
  styles: `
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      border: none;
      padding: 0;
      margin: 0;
    }
    [hidden] {
      display: none;
    }
    .seccion {
      padding: 0.75rem;
      border: 1px solid var(--color-border);
      border-radius: 0.75rem;
    }
    legend {
      font-weight: 600;
    }
    .campo,
    .acciones {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .campo input {
      flex: 1 1 10rem;
    }
  `,
})
export class EditarPlantilla {
  private readonly servicio = inject(PlantillasService);
  private readonly router = inject(Router);

  readonly plantillaId = input<string>();
  readonly desde = input<string>();

  protected readonly tipos = TIPOS_HISTORIA;
  protected readonly escalas = Object.entries(ESCALAS).map(([id, { nombre }]) => ({ id: id as Escala, nombre }));
  protected readonly nueva = computed(() => !this.plantillaId());
  protected readonly deTipo = computed(() => esDeTipo(this.plantillaId() ?? ''));
  protected readonly plantilla = rxResource({
    params: () => this.plantillaId() ?? this.desde() ?? PLANTILLA_SIN_TIPO.id,
    stream: ({ params }) => this.servicio.plantilla(params),
  });
  // value() de un recurso con error lanza una excepción: se lee solo si hay valor
  protected readonly guardada = computed(() => (this.plantilla.hasValue() ? this.plantilla.value() : undefined));
  private readonly porTipo = toSignal(this.servicio.porTipo().pipe(catchError((error) => (console.error(error), of(undefined)))));
  // El tipo guardado, no el del formulario: se propone para el tipo que la plantilla ya tiene
  protected readonly tipoGuardado = computed(() => this.guardada()?.tipoHistoria);
  protected readonly propuesta = computed(() => {
    const tipo = this.tipoGuardado();
    return !!tipo && this.porTipo()?.[tipo] === this.plantillaId();
  });
  protected readonly datos = signal<DatosPlantilla>(copia(PLANTILLA_SIN_TIPO));
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');

  constructor() {
    effect(() => {
      const plantilla = this.guardada();
      if (!plantilla) return;
      const datos = { ...copia(plantilla), nombre: this.nueva() ? '' : plantilla.nombre };
      this.inicial = JSON.stringify(limpia(datos));
      this.datos.set(datos);
    });
  }

  // Lo mira sinCambiosPendientes (salir-editando.ts). El formulario edita el mismo objeto, así que se compara al preguntar
  private inicial = '';
  conCambios() {
    return !!this.inicial && JSON.stringify(limpia(this.datos())) !== this.inicial;
  }

  // Las listas se cambian en el lugar (el formulario edita el mismo objeto) y se avisa con una copia del objeto
  private cambiar(accion: () => void) {
    accion();
    this.datos.update((datos) => ({ ...datos }));
  }

  protected agregarSeccion() {
    this.cambiar(() => this.datos().secciones.push({ titulo: '', instruccion: '', campos: [] }));
  }

  protected agregarCampo(seccion: Seccion) {
    this.cambiar(() => seccion.campos.push({ nombre: '', tipo: 'texto' }));
  }

  // Al pasar a escala se ve la que se va a guardar
  protected cambiarTipo(campo: Campo, tipo: Campo['tipo']) {
    this.cambiar(() => Object.assign(campo, { tipo }, tipo === 'escala' && !campo.escala ? { escala: 'lawton' } : {}));
  }

  protected quitar(lista: unknown[], indice: number) {
    this.cambiar(() => lista.splice(indice, 1));
  }

  protected guardar() {
    const datos = limpia(this.datos());
    return conOcupado(
      this.ocupado,
      this.error,
      async () => {
        const id = this.plantillaId();
        if (id) await this.servicio.actualizar(id, datos);
        else await this.servicio.crear(datos);
        this.inicial = '';
        await this.router.navigateByUrl('/plantillas');
      },
      'No se pudo guardar la plantilla. Probá de nuevo.',
    );
  }

  protected proponer(tipo: NonNullable<DatosPlantilla['tipoHistoria']>) {
    return conOcupado(this.ocupado, this.error, () => this.servicio.elegirParaTipo(tipo, this.plantillaId()!), 'No se pudo elegir la plantilla. Probá de nuevo.');
  }

  // Si era la propuesta para su tipo, vuelve a serlo la del código
  protected borrar() {
    if (!confirm('¿Borrar esta plantilla?')) return;
    const tipo = this.tipoGuardado();
    return conOcupado(
      this.ocupado,
      this.error,
      async () => {
        if (tipo && this.propuesta()) await this.servicio.elegirParaTipo(tipo, PLANTILLAS_DE_TIPO[tipo].id);
        await this.servicio.borrar(this.plantillaId()!);
        this.inicial = '';
        await this.router.navigateByUrl('/plantillas');
      },
      'No se pudo borrar la plantilla. Probá de nuevo.',
    );
  }
}

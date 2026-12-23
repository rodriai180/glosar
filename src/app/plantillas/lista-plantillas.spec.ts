import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ListaPlantillas } from './lista-plantillas';
import { PlantillasService } from './plantillas.service';
import { DE_TIPO } from './tipos';

describe('ListaPlantillas', () => {
  it('muestra las de los tipos de historia y las propias, y marca la que se propone para cada tipo', async () => {
    const propia = { id: 'p1', nombre: 'VGI corta', tipoHistoria: 'Geriatría (VGI)', secciones: [] };
    const porTipo = { ...Object.fromEntries(DE_TIPO.map((p) => [p.tipoHistoria, p.id])), 'Geriatría (VGI)': 'p1' };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PlantillasService, useValue: { plantillas: () => of([...DE_TIPO, propia]), porTipo: () => of(porTipo) } }],
    });
    const fixture = TestBed.createComponent(ListaPlantillas);
    await fixture.whenStable();
    const filas = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li a')].map((a) => [a.getAttribute('href'), a.textContent!.trim()]);
    expect(filas).toEqual([
      ['/plantillas/tipo-vgi', 'VGI - Historia clínica geriátricaGeriatría (VGI)'],
      ['/plantillas/tipo-seguimiento', 'Seguimiento geriátrico (provisoria)Se usa en Seguimiento geriátrico'],
      ['/plantillas/tipo-medicina-interna', 'Medicina interna (provisoria)Se usa en Medicina interna'],
      ['/plantillas/tipo-emergencia', 'Emergencia (provisoria)Se usa en Emergencia'],
      ['/plantillas/p1', 'VGI cortaSe usa en Geriatría (VGI)'],
    ]);
  });

  it('si no cargan lo dice y deja reintentar', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PlantillasService, useValue: { plantillas: () => throwError(() => new Error('sin red')), porTipo: () => of({}) } }],
    });
    const fixture = TestBed.createComponent(ListaPlantillas);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-no-cargo')!.textContent).toContain('No se pudieron cargar las plantillas.');
  });
});

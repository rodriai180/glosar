import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ListaPlantillas } from './lista-plantillas';
import { PlantillasService } from './plantillas.service';
import { DE_TIPO } from './tipos';

describe('ListaPlantillas', () => {
  it('muestra las de los tipos de historia y las propias, y marca la que se propone para cada tipo', () => {
    const propia = { id: 'p1', nombre: 'VGI corta', tipoHistoria: 'Geriatría (VGI)', secciones: [] };
    const porTipo = { ...Object.fromEntries(DE_TIPO.map((p) => [p.tipoHistoria, p.id])), 'Geriatría (VGI)': 'p1' };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PlantillasService, useValue: { plantillas: () => of([...DE_TIPO, propia]), porTipo: () => of(porTipo) } }],
    });
    const fixture = TestBed.createComponent(ListaPlantillas);
    fixture.detectChanges();
    const filas = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li a')].map((a) => [a.getAttribute('href'), a.textContent!.trim()]);
    expect(filas).toEqual([
      ['/plantillas/tipo-vgi', 'VGI - Historia clínica geriátricaGeriatría (VGI)'],
      ['/plantillas/tipo-seguimiento', 'Seguimiento geriátrico (provisoria)Seguimiento geriátrico · Se propone'],
      ['/plantillas/tipo-medicina-interna', 'Medicina interna (provisoria)Medicina interna · Se propone'],
      ['/plantillas/tipo-emergencia', 'Emergencia (provisoria)Emergencia · Se propone'],
      ['/plantillas/p1', 'VGI cortaGeriatría (VGI) · Se propone'],
    ]);
  });
});

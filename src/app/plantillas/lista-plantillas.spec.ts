import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ListaPlantillas } from './lista-plantillas';
import { PLANTILLA_POR_DEFECTO, PlantillasService } from './plantillas.service';

describe('ListaPlantillas', () => {
  function mostrar(predeterminada: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: PlantillasService,
          useValue: {
            plantillas: () => of([PLANTILLA_POR_DEFECTO, { id: 'p1', nombre: 'Control', contenido: 'Motivo:' }]),
            predeterminada: () => of(predeterminada),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ListaPlantillas);
    fixture.detectChanges();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('li a')].map((a) => [a.getAttribute('href'), a.textContent!.trim()]);
  }

  it('muestra la de por defecto y las propias, y marca la predeterminada', () => {
    expect(mostrar('p1')).toEqual([
      ['/plantillas/por-defecto', 'Plantilla por defecto'],
      ['/plantillas/p1', 'ControlPredeterminada'],
    ]);
    TestBed.resetTestingModule();
    expect(mostrar('por-defecto')[0][1]).toBe('Plantilla por defectoPredeterminada');
  });
});

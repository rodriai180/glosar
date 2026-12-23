import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { RegistroService } from '../registro/registro.service';
import { AdjuntosService } from './adjuntos.service';
import { ListaAdjuntos } from './lista-adjuntos';

describe('ListaAdjuntos', () => {
  it('si no carga lo dice, sin decir que no hay estudios, y Reintentar los trae', async () => {
    const adjuntos = vi.fn().mockReturnValueOnce(throwError(() => new Error('sin red')));
    adjuntos.mockReturnValue(of([{ id: 'a1', titulo: 'Hemograma', tipo: 'pdf', fechaEstudio: '2026-05-20' }]));
    TestBed.configureTestingModule({ providers: [{ provide: AdjuntosService, useValue: { adjuntos } }, { provide: RegistroService, useValue: {} }] });
    const fixture = TestBed.createComponent(ListaAdjuntos);
    fixture.componentRef.setInput('pacienteId', 'pa');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudieron cargar los estudios.');
    expect(elemento.textContent).not.toContain('Todavía no hay estudios');
    elemento.querySelector<HTMLButtonElement>('app-no-cargo button')!.click();
    await fixture.whenStable();
    expect(elemento.querySelector('li strong')!.textContent).toBe('Hemograma');
    expect(elemento.querySelector('app-no-cargo')).toBeNull();
  });
});

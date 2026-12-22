import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { IndicadorUso } from './indicador-uso';
import { UsoIaService } from './uso-ia.service';

describe('IndicadorUso', () => {
  function mostrar(llamadas: number) {
    TestBed.configureTestingModule({ providers: [{ provide: UsoIaService, useValue: { llamadasHoy: () => of(llamadas) } }] });
    const fixture = TestBed.createComponent(IndicadorUso);
    fixture.detectChanges();
    const span = (fixture.nativeElement as HTMLElement).querySelector('span')!;
    return { texto: span.textContent!.trim(), aviso: span.classList.contains('aviso') };
  }

  it('muestra las llamadas de hoy sobre el límite', () => {
    expect(mostrar(23)).toEqual({ texto: 'IA hoy: 23 de 500', aviso: false });
  });

  it('avisa al cruzar el 80%', () => {
    expect(mostrar(399).aviso).toBe(false);
    TestBed.resetTestingModule();
    expect(mostrar(400)).toEqual({ texto: 'IA hoy: 400 de 500 (queda poco)', aviso: true });
  });

  it('indica cuando se agotó', () => {
    expect(mostrar(500)).toEqual({ texto: 'IA hoy: 500 de 500 (agotada)', aviso: true });
  });
});

describe('IndicadorUso como aviso', () => {
  function aviso(llamadas: number) {
    TestBed.configureTestingModule({ providers: [{ provide: UsoIaService, useValue: { llamadasHoy: () => of(llamadas) } }] });
    const fixture = TestBed.createComponent(IndicadorUso);
    fixture.componentRef.setInput('soloAviso', true);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent!.trim();
  }

  it('R13: no se ve por debajo del 80 % y avisa desde ahí', () => {
    expect(aviso(399)).toBe('');
    TestBed.resetTestingModule();
    expect(aviso(400)).toBe('IA hoy: 400 de 500 (queda poco)');
    TestBed.resetTestingModule();
    expect(aviso(500)).toBe('IA hoy: 500 de 500 (agotada)');
  });
});

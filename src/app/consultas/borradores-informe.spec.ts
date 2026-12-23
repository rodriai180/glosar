import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClaveService } from '../cifrado/clave.service';
import { SIN_EVENTOS } from '../evolucion/eventos';
import { BorradoresInforme } from './borradores-informe';

describe('BorradoresInforme', () => {
  const borrador = { secciones: [{ titulo: 'Plan', campos: [{ nombre: 'Plan', tipo: 'texto' as const, valor: 'Control en un mes' }] }], eventos: SIN_EVENTOS, origen: { plantilla: 'p1', datos: '' } };

  it('guarda el borrador de cada consulta hasta olvidarlo', () => {
    TestBed.configureTestingModule({ providers: [{ provide: ClaveService, useValue: { clave: signal({}) } }] });
    const borradores = TestBed.inject(BorradoresInforme);
    borradores.guardar('co', borrador);
    expect(borradores.leer('co')).toBe(borrador);
    expect(borradores.leer('otra')).toBeUndefined();
    borradores.olvidar('co');
    expect(borradores.leer('co')).toBeUndefined();
  });

  it('se olvida junto con la clave (salir, recargar o 30 minutos sin uso)', () => {
    const clave = signal<object | null>({});
    TestBed.configureTestingModule({ providers: [{ provide: ClaveService, useValue: { clave } }] });
    const borradores = TestBed.inject(BorradoresInforme);
    TestBed.tick();
    borradores.guardar('co', borrador);
    clave.set(null);
    TestBed.tick();
    expect(borradores.leer('co')).toBeUndefined();
    // Una respuesta que llega con la app bloqueada tampoco queda
    borradores.guardar('co', borrador);
    expect(borradores.leer('co')).toBeUndefined();
  });
});

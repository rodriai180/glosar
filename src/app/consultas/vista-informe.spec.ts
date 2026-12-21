import { TestBed } from '@angular/core/testing';
import { Timestamp } from 'firebase/firestore';
import { Informe } from '../shared/modelo';
import { VistaInforme } from './vista-informe';

describe('VistaInforme', () => {
  function mostrar(informe: Informe) {
    const fixture = TestBed.createComponent(VistaInforme);
    fixture.componentRef.setInput('informe', informe);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const confirmado = Timestamp.now();

  it('muestra cada sección con sus campos; los vacíos no van y una sección vacía dice "Sin datos"', () => {
    const elemento = mostrar({
      plantillaId: 'tipo-vgi',
      plantillaNombre: 'VGI',
      confirmado,
      secciones: [
        { titulo: 'Motivo de consulta', campos: [{ nombre: 'Motivo de consulta', tipo: 'texto', valor: 'Caídas' }] },
        {
          titulo: 'Valoración mental',
          campos: [
            { nombre: 'Cognitivo', tipo: 'texto', valor: '' },
            { nombre: 'Pfeiffer', tipo: 'escala', escala: 'pfeiffer', valor: [0, 0, 1, 0, 0, 0, 1, 1, 0, 0] },
          ],
        },
        { titulo: 'Examen físico', campos: [{ nombre: 'Examen físico', tipo: 'texto', valor: '' }] },
      ],
    });
    const secciones = [...elemento.querySelectorAll('section')].map((s) => [...s.querySelectorAll('h3, p')].map((e) => e.textContent!.replace(/\s+/g, ' ').trim()));
    expect(secciones).toEqual([
      ['Motivo de consulta', 'Caídas'],
      ['Valoración mental', 'Pfeiffer: 3 de 10, deterioro cognitivo leve'],
      ['Examen físico', 'Sin datos'],
    ]);
  });

  it('un informe de la v1 se ve como un texto', () => {
    const elemento = mostrar({ texto: 'Motivo: control', plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado });
    expect(elemento.querySelector('h3')).toBeNull();
    expect(elemento.querySelector('.texto')!.textContent!.trim()).toBe('Motivo: control');
  });
});

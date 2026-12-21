import { TestBed } from '@angular/core/testing';
import { Imagenes } from './imagen';
import { Tapar } from './tapar';

describe('Tapar', () => {
  it('cada arrastre suma una zona en píxeles de la foto, y lo que sale es la foto con esas zonas tapadas', async () => {
    const tapada = new Blob(['tapada']);
    const imagenes = { tapada: vi.fn().mockResolvedValue(tapada) };
    TestBed.configureTestingModule({ providers: [{ provide: Imagenes, useValue: imagenes }] });
    const fixture = TestBed.createComponent(Tapar);
    const foto = Object.assign(document.createElement('canvas'), { width: 1600, height: 800 });
    fixture.componentRef.setInput('foto', foto);
    const emitidas: Blob[] = [];
    fixture.componentInstance.tapada.subscribe((blob) => emitidas.push(blob));
    await fixture.whenStable();

    const lienzo = (fixture.nativeElement as HTMLElement).querySelector('canvas')!;
    // jsdom no tiene punteros reales; en pantalla se ve a la mitad del tamaño real
    lienzo.setPointerCapture = vi.fn();
    vi.spyOn(lienzo, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800, height: 400 } as DOMRect);
    const puntero = (tipo: string, x: number, y: number) => lienzo.dispatchEvent(new MouseEvent(tipo, { clientX: x, clientY: y }));
    puntero('pointerdown', 10, 20);
    puntero('pointermove', 110, 70);
    puntero('pointerup', 110, 70);
    await fixture.whenStable();

    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) => b.textContent!.includes('Listo'))!.click();
    await fixture.whenStable();
    expect(imagenes.tapada).toHaveBeenCalledWith(foto, [{ x: 20, y: 40, ancho: 200, alto: 100 }]);
    expect(emitidas).toEqual([tapada]);
  });
});

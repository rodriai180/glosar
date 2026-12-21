import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ErrorIa, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { Adjuntar } from './adjuntar';
import { AdjuntosService } from './adjuntos.service';
import { Imagenes } from './imagen';
import { Tapar } from './tapar';
import { MENSAJE_GRANDE } from './trozos';

describe('Adjuntar', () => {
  const reducida = document.createElement('canvas');
  const tapada = new Blob(['tapada'], { type: 'image/jpeg' });
  const imagenes = { reducir: vi.fn(), tapada: vi.fn() };
  const ia = { leerEstudio: vi.fn() };
  const adjuntos = { guardar: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        { provide: Imagenes, useValue: imagenes },
        { provide: IaService, useValue: ia },
        { provide: AdjuntosService, useValue: adjuntos },
      ],
    });
    const fixture = TestBed.createComponent(Adjuntar);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const elegir = async (archivo: File, indice: number) => {
      const entrada = elemento.querySelectorAll('input[type=file]')[indice] as HTMLInputElement;
      Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
      entrada.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const boton = (texto: string) => [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
    return { fixture, elemento, elegir, boton };
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    imagenes.reducir.mockReset().mockResolvedValue(reducida);
    ia.leerEstudio.mockReset().mockResolvedValue({
      titulo: 'Hemograma',
      fecha: '2026-12-10',
      resultados: [
        { estudio: 'Hemoglobina', valor: '13,2', unidad: 'g/dL' },
        { estudio: 'Leucocitos', valor: '6.800', unidad: '/mm3' },
      ],
    });
    adjuntos.guardar.mockReset().mockResolvedValue('ad1');
  });

  it('la foto se tapa antes de todo; la IA recibe la versión tapada y una foto de un hemograma da resultados con su fecha', async () => {
    const { fixture, elemento, elegir, boton } = await abrir();
    await elegir(new File(['foto original'], 'hemograma de ana.jpg', { type: 'image/jpeg' }), 1);
    expect(imagenes.reducir).toHaveBeenCalled();
    expect(ia.leerEstudio).not.toHaveBeenCalled();

    fixture.debugElement.query(By.directive(Tapar)).componentInstance.tapada.emit(tapada);
    await fixture.whenStable();
    expect(ia.leerEstudio).toHaveBeenCalledExactlyOnceWith(tapada);
    expect(elemento.querySelector<HTMLInputElement>('input[name=titulo]')!.value).toBe('Hemograma');
    expect(elemento.querySelector('app-revisar-eventos')!.textContent).not.toContain('Medicación');

    boton('Guardar estudio').click();
    await fixture.whenStable();
    expect(adjuntos.guardar).toHaveBeenCalledWith('pa', 'co', { archivo: tapada, tipo: 'foto', titulo: 'Hemograma', fechaEstudio: '2026-12-10' }, [
      { estudio: 'Hemoglobina', valor: 13.2, unidad: 'g/dL', fecha: '2026-12-10' },
      { estudio: 'Leucocitos', valor: 6800, unidad: '/mm3', fecha: '2026-12-10' },
    ]);
  });

  it('un adjunto de más de 5 MB se rechaza con un mensaje claro', async () => {
    const { elemento, elegir } = await abrir();
    await elegir(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'estudio.pdf', { type: 'application/pdf' }), 2);
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain(MENSAJE_GRANDE);
    expect(ia.leerEstudio).not.toHaveBeenCalled();
  });

  it('un PDF solo sigue si la médica confirma que no tiene datos identificables', async () => {
    const { fixture, elemento, elegir, boton } = await abrir();
    const pdf = new File(['%PDF'], 'estudio.pdf', { type: 'application/pdf' });
    await elegir(pdf, 2);
    expect(boton('Seguir').disabled).toBe(true);
    const casilla = elemento.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    casilla.click();
    await fixture.whenStable();
    boton('Seguir').click();
    await fixture.whenStable();
    expect(ia.leerEstudio).toHaveBeenCalledWith(pdf);
  });

  it('sin fecha válida en el estudio, la médica la completa y se copia a los resultados', async () => {
    ia.leerEstudio.mockResolvedValue({ titulo: 'Glucemia', fecha: '10/12/2026', resultados: [{ estudio: 'Glucemia', valor: '98', unidad: 'mg/dL' }] });
    const { fixture, elemento, elegir, boton } = await abrir();
    await elegir(new File(['x'], 'a.jpg', { type: 'image/jpeg' }), 0);
    fixture.debugElement.query(By.directive(Tapar)).componentInstance.tapada.emit(tapada);
    await fixture.whenStable();
    expect(boton('Guardar estudio').disabled).toBe(true);
    const fecha = elemento.querySelector<HTMLInputElement>('input[name=fecha]')!;
    fecha.value = '2026-12-10';
    fecha.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    boton('Guardar estudio').click();
    await fixture.whenStable();
    expect(adjuntos.guardar).toHaveBeenCalledWith('pa', 'co', expect.objectContaining({ fechaEstudio: '2026-12-10' }), [
      { estudio: 'Glucemia', valor: 98, unidad: 'mg/dL', fecha: '2026-12-10' },
    ]);
  });

  it('si la IA falla, se guarda igual con título y fecha', async () => {
    ia.leerEstudio.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { fixture, elemento, elegir, boton } = await abrir();
    await elegir(new File(['x'], 'a.jpg', { type: 'image/jpeg' }), 0);
    fixture.debugElement.query(By.directive(Tapar)).componentInstance.tapada.emit(tapada);
    await fixture.whenStable();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain(MENSAJE_AGOTADO);
    expect(boton('Guardar estudio').disabled).toBe(true);
    const titulo = elemento.querySelector<HTMLInputElement>('input[name=titulo]')!;
    titulo.value = 'Ecografía';
    titulo.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(boton('Guardar estudio').disabled).toBe(false);
  });
});

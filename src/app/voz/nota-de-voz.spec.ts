import { TestBed } from '@angular/core/testing';
import { ErrorIa, IaService, MENSAJE_AGOTADO, NotaTranscripta } from '../ia/ia.service';
import { Grabadora } from './grabadora';
import { NotaDeVoz } from './nota-de-voz';

describe('NotaDeVoz', () => {
  const audio = new Blob(['audio'], { type: 'audio/webm' });
  const grabadora = { iniciar: vi.fn(), detener: vi.fn() };
  const ia = { transcribir: vi.fn() };

  async function crear() {
    TestBed.configureTestingModule({
      providers: [
        { provide: Grabadora, useValue: grabadora },
        { provide: IaService, useValue: ia },
      ],
    });
    const fixture = TestBed.createComponent(NotaDeVoz);
    const transcriptas: NotaTranscripta[] = [];
    fixture.componentInstance.transcripta.subscribe((texto) => transcriptas.push(texto));
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = async () => {
      elemento.querySelector('button')!.click();
      await fixture.whenStable();
    };
    const ver = () => ({ boton: elemento.querySelector('button')!.textContent!.trim(), aviso: elemento.querySelector('p')?.textContent?.trim() });
    return { tocar, ver, transcriptas };
  }

  beforeEach(() => {
    grabadora.iniciar.mockReset().mockResolvedValue(undefined);
    grabadora.detener.mockReset().mockResolvedValue(audio);
    ia.transcribir.mockReset().mockResolvedValue({ texto: 'Dolor lumbar hace tres días.', cerrar: false, secciones: [], pendientes: [] });
  });

  it('graba, transcribe y emite solo el texto', async () => {
    const { tocar, ver, transcriptas } = await crear();
    expect(ver().boton).toBe('Grabar');

    await tocar();
    expect(ver()).toEqual({ boton: 'Detener', aviso: 'Grabando... Tocá Detener cuando termines.' });

    await tocar();
    expect(ia.transcribir).toHaveBeenCalledWith(audio, []);
    expect(transcriptas).toEqual([{ texto: 'Dolor lumbar hace tres días.', cerrar: false, secciones: [], pendientes: [] }]);
    expect(ver()).toEqual({ boton: 'Grabar', aviso: undefined });
  });

  it('muestra que está transcribiendo mientras espera a la IA', async () => {
    let responder!: (nota: NotaTranscripta) => void;
    ia.transcribir.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const { tocar, ver } = await crear();
    await tocar();
    const detener = tocar();
    await new Promise((resolve) => setTimeout(resolve));
    expect(ver()).toEqual({ boton: 'Transcribiendo...', aviso: 'Transcribiendo la nota de voz...' });
    responder({ texto: 'Listo', cerrar: false, secciones: [], pendientes: [] });
    await detener;
  });

  it('con el permiso de micrófono denegado muestra un mensaje claro', async () => {
    grabadora.iniciar.mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    const { tocar, ver } = await crear();
    await tocar();
    expect(ver()).toEqual({ boton: 'Grabar', aviso: 'No hay permiso para usar el micrófono. Habilitalo en la configuración del navegador.' });
  });

  it('si la IA falla muestra su mensaje y no emite nada', async () => {
    ia.transcribir.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { tocar, ver, transcriptas } = await crear();
    await tocar();
    await tocar();
    expect(ver()).toEqual({ boton: 'Grabar', aviso: MENSAJE_AGOTADO });
    expect(transcriptas).toEqual([]);
  });

  it('si no se entendió nada no emite un mensaje vacío', async () => {
    ia.transcribir.mockResolvedValue({ texto: '', cerrar: false, secciones: [], pendientes: [] });
    const { tocar, ver, transcriptas } = await crear();
    await tocar();
    await tocar();
    expect(ver().aviso).toBe('No se entendió el audio. Probá de nuevo.');
    expect(transcriptas).toEqual([]);
  });
});

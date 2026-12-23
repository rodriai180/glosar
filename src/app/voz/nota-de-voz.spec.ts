import { TestBed } from '@angular/core/testing';
import { ErrorIa, IaService, MENSAJE_AGOTADO, NotaTranscripta } from '../ia/ia.service';
import { Grabadora } from './grabadora';
import { MENSAJE_SIN_MICROFONO, NotaDeVoz } from './nota-de-voz';

describe('NotaDeVoz', () => {
  const audio = new Blob(['audio'], { type: 'audio/webm' });
  const grabadora = { iniciar: vi.fn(), detener: vi.fn() };
  const ia = { transcribir: vi.fn() };
  const nota = { texto: 'Dolor lumbar hace tres días.', cerrar: false, secciones: [], pendientes: [] };

  async function crear(principal = true) {
    TestBed.configureTestingModule({
      providers: [
        { provide: Grabadora, useValue: grabadora },
        { provide: IaService, useValue: ia },
      ],
    });
    const fixture = TestBed.createComponent(NotaDeVoz);
    fixture.componentRef.setInput('principal', principal);
    const transcriptas: NotaTranscripta[] = [];
    let pidioEscribir = 0;
    fixture.componentInstance.transcripta.subscribe((texto) => transcriptas.push(texto));
    fixture.componentInstance.escribir.subscribe(() => pidioEscribir++);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const botones = () => [...elemento.querySelectorAll('button')].map((b) => b.textContent!.replace(/\s+/g, ' ').trim());
    const tocar = async (texto?: string) => {
      const boton = [...elemento.querySelectorAll('button')].find((b) => !texto || b.textContent!.trim() === texto)!;
      boton.click();
      await fixture.whenStable();
    };
    const ver = () => ({ boton: botones()[0], aviso: elemento.querySelector('.aviso p')?.textContent?.trim() });
    return { fixture, elemento, tocar, ver, botones, transcriptas, pidioEscribir: () => pidioEscribir };
  }

  beforeEach(() => {
    grabadora.iniciar.mockReset().mockResolvedValue(undefined);
    grabadora.detener.mockReset().mockResolvedValue(audio);
    ia.transcribir.mockReset().mockResolvedValue(nota);
  });

  afterEach(() => vi.useRealTimers());

  it('graba, transcribe y emite solo el texto', async () => {
    const { tocar, ver, transcriptas } = await crear();
    expect(ver().boton).toBe('Grabar');

    await tocar();
    expect(ver()).toEqual({ boton: 'Detener 0:00', aviso: 'Grabando... Tocá Detener cuando termines.' });

    await tocar();
    expect(ia.transcribir).toHaveBeenCalledWith(audio, []);
    expect(transcriptas).toEqual([nota]);
    expect(ver()).toEqual({ boton: 'Grabar', aviso: undefined });
  });

  it('R8: irse de la pantalla mientras graba apaga el micrófono y no transcribe', async () => {
    const { fixture, tocar } = await crear();
    await tocar();
    fixture.destroy();
    expect(grabadora.detener).toHaveBeenCalledOnce();
    expect(ia.transcribir).not.toHaveBeenCalled();
  });

  it('R8: si el permiso del micrófono llega después de irse de la pantalla, no empieza a grabar', async () => {
    let permitir!: () => void;
    grabadora.iniciar.mockReturnValue(new Promise<void>((resolve) => (permitir = resolve)));
    const { fixture, elemento, tocar } = await crear();
    await tocar();
    // Esperando el permiso, un segundo toque no abre otro micrófono
    expect(elemento.querySelector('button')!.disabled).toBe(true);
    const sigue = grabadora.iniciar.mock.calls[0][0];
    expect(sigue()).toBe(true);
    fixture.destroy();
    expect(sigue()).toBe(false);
    permitir();
    await new Promise((resolve) => setTimeout(resolve));
    expect(fixture.componentInstance.grabando()).toBe(false);
  });

  it('grabando muestra el tiempo y cambia de color', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { fixture, elemento, tocar, ver } = await crear(true);
    await tocar();
    vi.advanceTimersByTime(65000);
    fixture.detectChanges();
    expect(ver().boton).toBe('Detener 1:05');
    expect(elemento.querySelector('button')!.classList).toContain('grabando');
    expect(fixture.componentInstance.conAudio()).toBe(true);
  });

  it('es el botón destacado solo donde es la acción principal', async () => {
    const principal = await crear(true);
    expect(principal.elemento.querySelector('button')!.classList).toContain('boton');
    expect(principal.elemento.classList).toContain('principal');
    TestBed.resetTestingModule();
    const otra = await crear(false);
    const microfono = otra.elemento.querySelector('button')!;
    expect(microfono.classList).toContain('boton-secundario');
    // Solo el ícono, con nombre para quien usa lector de pantalla
    expect(microfono.textContent!.trim()).toBe('');
    expect(microfono.getAttribute('aria-label')).toBe('Grabar nota de voz');
  });

  it('muestra que está transcribiendo mientras espera a la IA', async () => {
    let responder!: (nota: NotaTranscripta) => void;
    ia.transcribir.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const { tocar, ver } = await crear();
    await tocar();
    const detener = tocar();
    await new Promise((resolve) => setTimeout(resolve));
    expect(ver()).toEqual({ boton: 'Transcribiendo...', aviso: 'Transcribiendo la nota de voz...' });
    responder(nota);
    await detener;
  });

  it('sin permiso de micrófono explica cómo darlo y ofrece escribir', async () => {
    grabadora.iniciar.mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    const { tocar, ver, pidioEscribir } = await crear();
    await tocar();
    expect(ver()).toEqual({ boton: 'Grabar', aviso: MENSAJE_SIN_MICROFONO });
    await tocar('Escribir la nota');
    expect(pidioEscribir()).toBe(1);
  });

  it('R8: si la transcripción falla, Reintentar usa el mismo audio en memoria sin volver a grabar', async () => {
    ia.transcribir.mockRejectedValueOnce(new ErrorIa(MENSAJE_AGOTADO));
    const { fixture, tocar, ver, botones, transcriptas } = await crear();
    await tocar();
    await tocar();
    // Descartar va en el aviso, arriba: en la fila solo queda Reintentar, en el lugar de Grabar
    expect(botones()).toEqual(['Reintentar', 'Descartar la grabación']);
    expect(ver().aviso).toBe(`${MENSAJE_AGOTADO} La grabación no se perdió.`);
    expect(transcriptas).toEqual([]);
    expect(fixture.componentInstance.conAudio()).toBe(true);

    await tocar('Reintentar');
    expect(grabadora.iniciar).toHaveBeenCalledTimes(1);
    expect(ia.transcribir).toHaveBeenNthCalledWith(2, audio, []);
    expect(transcriptas).toEqual([nota]);
    expect(fixture.componentInstance.conAudio()).toBe(false);
  });

  it('R8: Descartar olvida el audio', async () => {
    ia.transcribir.mockRejectedValue(new Error('red'));
    const { fixture, tocar, ver } = await crear();
    await tocar();
    await tocar();
    await tocar('Descartar la grabación');
    expect(ver()).toEqual({ boton: 'Grabar', aviso: undefined });
    expect(fixture.componentInstance.conAudio()).toBe(false);
  });

  it('si no se puede terminar la grabación lo dice y vuelve a Grabar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { tocar, ver } = await crear();
    await tocar();
    grabadora.detener.mockImplementationOnce(async () => Promise.reject(new Error('micrófono')));
    await tocar();
    expect(ver()).toEqual({ boton: 'Grabar', aviso: 'No se pudo terminar la grabación. Probá de nuevo o escribí la nota.' });
    expect(ia.transcribir).not.toHaveBeenCalled();
  });

  it('si no se entendió nada no emite un mensaje vacío y deja reintentar', async () => {
    ia.transcribir.mockResolvedValue({ texto: '', cerrar: false, secciones: [], pendientes: [] });
    const { tocar, ver, botones, transcriptas } = await crear();
    await tocar();
    await tocar();
    expect(ver().aviso).toBe('No se entendió el audio. La grabación no se perdió.');
    expect(botones()).toEqual(['Reintentar', 'Descartar la grabación']);
    expect(transcriptas).toEqual([]);
  });
});

import { Grabadora } from './grabadora';

describe('Grabadora', () => {
  const detenerPista = vi.fn();

  // jsdom no tiene micrófono ni MediaRecorder: se simulan
  class MediaRecorderFalso {
    mimeType = 'audio/webm;codecs=opus';
    ondataavailable?: (evento: { data: Blob }) => void;
    onstop?: () => void;
    constructor(readonly stream: { getTracks: () => { stop: () => void }[] }) {}
    start() {}
    stop() {
      this.ondataavailable!({ data: new Blob(['ab']) });
      this.ondataavailable!({ data: new Blob(['cd']) });
      this.onstop!();
    }
  }

  beforeEach(() => {
    vi.stubGlobal('MediaRecorder', MediaRecorderFalso);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop: detenerPista }] }) } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('junta lo grabado en un solo audio con el formato del navegador y apaga el micrófono', async () => {
    const grabadora = new Grabadora();
    await grabadora.iniciar();
    const audio = await grabadora.detener();
    expect(audio.type).toBe('audio/webm;codecs=opus');
    expect(await audio.text()).toBe('abcd');
    expect(detenerPista).toHaveBeenCalled();
  });

  it('R8: si al llegar el permiso ya no hace falta, apaga el micrófono sin grabar', async () => {
    detenerPista.mockReset();
    const empezar = vi.spyOn(MediaRecorderFalso.prototype, 'start');
    await new Grabadora().iniciar(() => false);
    expect(detenerPista).toHaveBeenCalledOnce();
    expect(empezar).not.toHaveBeenCalled();
  });
});

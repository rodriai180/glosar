import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ClaveService } from '../cifrado/clave.service';
import { ErrorIa, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { UsoIaService } from '../ia/uso-ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { Seudonimos } from '../shared/seudonimos';
import { DURACION_TRAMO, EnVivo } from './en-vivo';
import { GrabadoraEnTramos } from './grabadora-en-tramos';

describe('EnVivo', () => {
  const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'].secciones;
  const seudonimos = new Seudonimos();
  let numero = 0;
  const grabadora = { abrir: vi.fn(), empezarTramo: vi.fn(), cortarTramo: vi.fn(), cerrar: vi.fn() };
  const ia = { transcribir: vi.fn(), faltantes: vi.fn() };
  const clave = { enUso: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        { provide: GrabadoraEnTramos, useValue: grabadora },
        { provide: IaService, useValue: ia },
        { provide: ClaveService, useValue: clave },
        { provide: PacientesService, useValue: { seudonimos: () => of(seudonimos) } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(12) } },
      ],
    });
    const fixture = TestBed.createComponent(EnVivo);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('secciones', vgi);
    const textos: string[] = [];
    const faltantes: unknown[] = [];
    const activa: boolean[] = [];
    fixture.componentInstance.activa.subscribe((a) => activa.push(a));
    fixture.componentInstance.transcripto.subscribe((t) => textos.push(t));
    fixture.componentInstance.faltantes.subscribe((f) => faltantes.push(f));
    // Con el reloj simulado, whenStable no termina: se avanza el reloj y se actualiza la vista a mano
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };
    const pasar = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    };
    return { elemento, tocar, pasar, textos, faltantes, activa };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    numero = 0;
    grabadora.abrir.mockReset().mockResolvedValue(undefined);
    grabadora.empezarTramo.mockReset();
    grabadora.cortarTramo.mockReset().mockImplementation(async () => new Blob([`tramo ${++numero}`]));
    grabadora.cerrar.mockReset();
    clave.enUso.mockReset();
    // El primer tramo tarda más que los otros: igual los mensajes salen en orden
    ia.transcribir.mockReset().mockImplementation(async (audio: Blob) => {
      const texto = await audio.text();
      if (texto === 'tramo 1') await new Promise((r) => setTimeout(r, 90_000));
      return { texto: `Texto del ${texto}`, cerrar: false, secciones: [], pendientes: [] };
    });
    ia.faltantes.mockReset().mockResolvedValue({ secciones: ['Valoración funcional'], pendientes: [] });
  });

  afterEach(() => vi.useRealTimers());

  it('3 tramos generan 3 mensajes en orden, y cada 3 tramos se actualizan los faltantes', async () => {
    const { tocar, pasar, textos, faltantes } = await abrir();
    await tocar('Consulta en vivo');
    await pasar(3 * DURACION_TRAMO);
    expect(textos).toEqual(['Texto del tramo 1', 'Texto del tramo 2', 'Texto del tramo 3']);
    expect(ia.faltantes).toHaveBeenCalledExactlyOnceWith('Texto del tramo 1\nTexto del tramo 2\nTexto del tramo 3', vgi, seudonimos);
    expect(faltantes).toEqual([{ secciones: ['Valoración funcional'], pendientes: [] }]);
    expect(grabadora.empezarTramo).toHaveBeenCalledTimes(4);
    // Cada tramo cuenta como uso: la clave no se bloquea en una consulta larga sin tocar la pantalla
    expect(clave.enUso).toHaveBeenCalledTimes(4);
  });

  it('pausar detiene las llamadas hasta reanudar', async () => {
    const { tocar, pasar, elemento } = await abrir();
    await tocar('Consulta en vivo');
    await pasar(30_000);
    await tocar('Pausar');
    await pasar(90_000);
    expect(ia.transcribir).toHaveBeenCalledOnce();
    expect(elemento.textContent).toContain('En pausa');
    await pasar(5 * DURACION_TRAMO);
    expect(ia.transcribir).toHaveBeenCalledOnce();
    await tocar('Reanudar');
    await pasar(DURACION_TRAMO);
    expect(ia.transcribir).toHaveBeenCalledTimes(2);
  });

  it('un tramo que falla se reintenta una vez y, si no, se avisa sin cortar la grabación', async () => {
    ia.transcribir.mockImplementation(async (audio: Blob) => {
      const texto = await audio.text();
      if (texto === 'tramo 1') throw new Error('sin red');
      return { texto: `Texto del ${texto}`, cerrar: false, secciones: [], pendientes: [] };
    });
    const { tocar, pasar, textos, elemento } = await abrir();
    await tocar('Consulta en vivo');
    await pasar(2 * DURACION_TRAMO);
    expect(ia.transcribir).toHaveBeenCalledTimes(3);
    expect(textos).toEqual(['Texto del tramo 2']);
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('la grabación sigue');
    expect(elemento.textContent).toContain('Grabando en vivo');
    // El uso de IA está en el Menú: acá no, con el paciente adelante
    expect(elemento.textContent).not.toContain('IA');
  });

  it('terminar apaga el micrófono y manda a faltantes lo que quedó', async () => {
    ia.transcribir.mockImplementation(async (audio: Blob) => ({ texto: `Texto del ${await audio.text()}`, cerrar: false, secciones: [], pendientes: [] }));
    const { tocar, pasar, textos, activa, elemento } = await abrir();
    await tocar('Consulta en vivo');
    await pasar(DURACION_TRAMO + 10_000);
    expect(activa).toEqual([true]);
    await tocar('Terminar');
    await pasar(0);
    expect(textos).toEqual(['Texto del tramo 1', 'Texto del tramo 2']);
    expect(elemento.textContent).toContain('Consulta en vivo');
    expect(activa).toEqual([true, false]);
    expect(grabadora.cerrar).toHaveBeenCalled();
    expect(ia.faltantes).toHaveBeenCalledExactlyOnceWith('Texto del tramo 1\nTexto del tramo 2', vgi, seudonimos);
  });

  it('si se agota la IA del día, la grabación se detiene sin reintentar', async () => {
    ia.transcribir.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { tocar, pasar, elemento, activa } = await abrir();
    await tocar('Consulta en vivo');
    await pasar(3 * DURACION_TRAMO);
    expect(ia.transcribir).toHaveBeenCalledOnce();
    expect(ia.faltantes).not.toHaveBeenCalled();
    expect(grabadora.cerrar).toHaveBeenCalled();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('La grabación en vivo se detuvo');
    expect(elemento.textContent).toContain('Consulta en vivo');
    expect(activa).toEqual([true, false]);
  });
});

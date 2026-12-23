import { AdjuntosService } from '../adjuntos/adjuntos.service';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of, throwError } from 'rxjs';
import { IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { ClaveService } from '../cifrado/clave.service';
import { GuiasService } from '../guias/guias.service';
import { EnVivo } from '../voz/en-vivo';
import { PlantillasService } from '../plantillas/plantillas.service';
import { DE_TIPO, PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { RegistroService } from '../registro/registro.service';
import { Barra } from '../shared/barra';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { PaginaConsulta } from './consulta';
import { ConsultasService } from './consultas.service';
import { PendientesService } from './pendientes.service';

describe('PaginaConsulta', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const consultas = { consulta: vi.fn(), mensajes: () => of([]), enviarMensaje: vi.fn(), marcarSecciones: vi.fn() };
  const pendientes = { pendientes: vi.fn(), crear: vi.fn(), cerrar: vi.fn() };
  const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
  const registro = { registrar: vi.fn() };

  async function abrir(estado: 'abierta' | 'cerrada', informe: unknown = null, extra: object = {}, estadoNavegacion?: object, fallaPrimero = false) {
    consultas.consulta.mockReset();
    if (fallaPrimero) consultas.consulta.mockReturnValueOnce(throwError(() => new Error('sin red')));
    consultas.consulta.mockReturnValue(of({ id: 'co', fecha, tipo: 'Control', motivo: 'Dolor lumbar', estado, cerrada: estado === 'cerrada' ? fecha : null, informe, ...extra }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ConsultasService, useValue: consultas }, { provide: IaService, useValue: {} }, { provide: RegistroService, useValue: registro }, { provide: PendientesService, useValue: pendientes }, { provide: AdjuntosService, useValue: { adjuntos: () => of([]) } }, { provide: PacientesService, useValue: { paciente: () => of({ nombre: 'Ana Pérez' }) } }, { provide: ClaveService, useValue: {} }, { provide: GuiasService, useValue: {} }, { provide: PlantillasService, useValue: { plantillas: () => of(DE_TIPO), porTipo: () => of({}) } }],
    });
    const router = TestBed.inject(Router);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    if (estadoNavegacion) vi.spyOn(router, 'currentNavigation').mockReturnValue({ extras: { state: estadoNavegacion } } as never);
    const fixture = TestBed.createComponent(PaginaConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    await fixture.whenStable();
    const notaDeVoz = () => fixture.debugElement.query(By.directive(NotaDeVoz)).componentInstance as NotaDeVoz;
    const dictar = async (texto: string, cerrar: boolean, secciones: string[] = [], lista: string[] = []) => {
      notaDeVoz().transcripta.emit({ texto, cerrar, secciones, pendientes: lista });
      await fixture.whenStable();
    };
    return { fixture, elemento: fixture.nativeElement as HTMLElement, dictar, navegar, notaDeVoz };
  }

  beforeEach(() => {
    consultas.enviarMensaje.mockReset().mockResolvedValue(undefined);
    consultas.marcarSecciones.mockReset().mockResolvedValue(undefined);
    pendientes.crear.mockReset().mockResolvedValue(undefined);
    pendientes.pendientes.mockReset().mockReturnValue(of([]));
    registro.registrar.mockReset().mockResolvedValue(undefined);
  });

  it('abrir la consulta queda en el registro de accesos', async () => {
    await abrir('abierta');
    expect(registro.registrar).toHaveBeenCalledExactlyOnceWith('ver', 'consulta', 'co', 'pa');
  });

  it('si no carga la consulta lo dice y "Reintentar" la recupera', async () => {
    const { fixture, elemento } = await abrir('abierta', null, {}, undefined, true);
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo cargar la consulta.');
    expect(elemento.querySelector('app-volver')).not.toBeNull();
    [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Reintentar')!.click();
    await fixture.whenStable();
    expect(elemento.querySelector('[role=alert]')).toBeNull();
    expect(elemento.textContent).toContain('Dolor lumbar');
  });

  it('el título es el nombre del paciente; debajo, la fecha, el tipo y el motivo', async () => {
    const { elemento } = await abrir('abierta');
    expect(elemento.querySelector('h1')!.textContent).toBe('Ana Pérez');
    expect(elemento.querySelector('.encabezado + p')!.textContent).toBe('18/12/2026 10:30 · Control · Dolor lumbar');
  });

  it('una nota normal se guarda como mensaje de voz y no dispara el cierre', async () => {
    const { dictar, navegar } = await abrir('abierta');
    await dictar('Sin fiebre', false);
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Sin fiebre', false, 'voz');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('"terminó la consulta, guardala y generá el informe" abre la revisión con el informe generado', async () => {
    const { dictar, navegar } = await abrir('abierta');
    await dictar('', true);
    expect(consultas.enviarMensaje).not.toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co', 'cerrar']);
  });

  it('si la nota trae contenido y el pedido de cierre, guarda el contenido y después abre la revisión', async () => {
    const { dictar, navegar } = await abrir('abierta');
    await dictar('Indico reposo', true);
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Indico reposo', false, 'voz');
    expect(navegar).toHaveBeenCalled();
  });

  it('cerrada: muestra el informe y una nota de voz queda como nota posterior, sin cierre', async () => {
    const { elemento, dictar, navegar } = await abrir('cerrada', { texto: 'Motivo: dolor lumbar', plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado: fecha });
    expect(elemento.querySelector('.informe')!.textContent).toContain('Motivo: dolor lumbar');
    expect(elemento.textContent).not.toContain('Cerrar consulta');
    await dictar('Llamó para avisar que mejoró', true);
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Llamó para avisar que mejoró', true, 'voz');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('abierta: muestra las secciones que faltan, y una nota sobre caídas marca "Valoración funcional" y crea el pendiente dictado', async () => {
    const { elemento, dictar, notaDeVoz } = await abrir('abierta', null, { plantilla: vgi, seccionesCubiertas: ['Ficha patronímica'] });
    expect(notaDeVoz().secciones()).toBe(vgi.secciones);
    expect(elemento.querySelector('app-faltantes summary')!.textContent!.trim()).toBe(
      'Faltan: Motivo de consulta, Biomédico, Valoración funcional, Valoración mental, Valoración social, Examen físico',
    );
    expect(elemento.querySelectorAll('app-faltantes button.falta')).toHaveLength(6);

    await dictar('Se cayó dos veces este mes. La próxima le pregunto por la vista.', false, ['Valoración funcional'], ['Preguntar por la vista']);
    expect(consultas.marcarSecciones).toHaveBeenCalledWith('pa', 'co', ['Valoración funcional'], true);
    expect(pendientes.crear).toHaveBeenCalledWith('pa', 'co', 'Preguntar por la vista', 'ia');
  });

  it('si no se pueden guardar las secciones o los pendientes del dictado, avisa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    consultas.marcarSecciones.mockRejectedValue(new Error('sin red'));
    const { elemento, dictar } = await abrir('abierta', null, { plantilla: vgi });
    await dictar('Se cayó', false, ['Valoración funcional']);
    expect(consultas.enviarMensaje).toHaveBeenCalled();
    expect(elemento.querySelector('.aviso')!.textContent).toContain('no las secciones cubiertas o los pendientes del dictado');
  });

  it('en vivo: cada tramo queda como transcripción en vivo y los faltantes marcan secciones', async () => {
    const { fixture } = await abrir('abierta', null, { plantilla: vgi });
    const enVivo = fixture.debugElement.query(By.directive(EnVivo)).componentInstance as EnVivo;
    enVivo.transcripto.emit('Refiere dos caídas');
    enVivo.faltantes.emit({ secciones: ['Valoración funcional'], pendientes: [] });
    await fixture.whenStable();
    expect(consultas.enviarMensaje).toHaveBeenCalledWith('pa', 'co', 'Refiere dos caídas', false, 'vivo');
    expect(consultas.marcarSecciones).toHaveBeenCalledWith('pa', 'co', ['Valoración funcional'], true);
  });

  it('abierta oculta la barra de navegación y la vuelve a mostrar al salir; cerrada la deja', async () => {
    const { fixture, elemento } = await abrir('abierta');
    const barra = TestBed.inject(Barra);
    expect(barra.oculta()).toBe(true);
    expect(elemento.querySelector('app-volver a')?.textContent).toContain('Volver al paciente');
    await fixture.whenStable();
    expect(elemento.querySelector('app-volver')!.classList).toContain('fijo');
    fixture.destroy();
    expect(barra.oculta()).toBe(false);
    TestBed.resetTestingModule();
    await abrir('cerrada');
    expect(TestBed.inject(Barra).oculta()).toBe(false);
  });

  it('con la grabación en vivo en curso no se puede cerrar la consulta ni salir', async () => {
    const { fixture, elemento } = await abrir('abierta', null, { plantilla: vgi });
    const enVivo = fixture.debugElement.query(By.directive(EnVivo)).componentInstance as EnVivo;
    enVivo.activa.emit(true);
    await fixture.whenStable();
    expect(elemento.textContent).not.toContain('Cerrar consulta');
    expect(elemento.textContent).not.toContain('Volver al paciente');
    expect(elemento.textContent).toContain('Terminá la grabación en vivo para cerrar');
    enVivo.activa.emit(false);
    await fixture.whenStable();
    expect(elemento.textContent).toContain('Cerrar consulta');
  });

  it('la médica marca o desmarca una sección tocándola', async () => {
    const { elemento } = await abrir('abierta', null, { plantilla: vgi, seccionesCubiertas: ['Ficha patronímica'] });
    const botones = [...elemento.querySelectorAll<HTMLButtonElement>('app-faltantes button')];
    botones[0].click();
    botones[1].click();
    expect(consultas.marcarSecciones).toHaveBeenNthCalledWith(1, 'pa', 'co', ['Ficha patronímica'], false);
    expect(consultas.marcarSecciones).toHaveBeenNthCalledWith(2, 'pa', 'co', [vgi.secciones[1].titulo], true);
  });

  it('cerrada: no muestra secciones ni manda la plantilla a la transcripción', async () => {
    const { elemento, notaDeVoz } = await abrir('cerrada', { texto: 'Informe', plantillaId: null, plantillaNombre: 'x', confirmado: fecha }, { plantilla: vgi });
    expect(elemento.querySelector('app-faltantes')).toBeNull();
    expect(notaDeVoz().secciones()).toEqual([]);
  });
});

describe('PaginaConsulta: documentar hablando', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
  const pendiente = (id: string, consultaOrigenId: string) => ({ id, texto: 'Pedir TSH', autor: 'medica', consultaOrigenId, estado: 'pendiente', creado: fecha });

  async function abrir(estado: 'abierta' | 'cerrada', estadoNavegacion?: object) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: { consulta: () => of({ id: 'co', fecha, tipo: 'Control', motivo: '', estado, cerrada: null, informe: null, plantilla: vgi, seccionesCubiertas: ['Ficha patronímica'] }), mensajes: () => of([]) } },
        { provide: PendientesService, useValue: { pendientes: () => of([pendiente('p1', 'anterior'), pendiente('p2', 'co'), { ...pendiente('p3', 'co'), estado: 'hecho' }]) } },
        { provide: IaService, useValue: {} },
        { provide: RegistroService, useValue: { registrar: vi.fn() } },
        { provide: AdjuntosService, useValue: { adjuntos: () => of([]) } },
        { provide: PacientesService, useValue: {} },
        { provide: ClaveService, useValue: {} },
        { provide: GuiasService, useValue: {} },
        { provide: PlantillasService, useValue: { plantillas: () => of(DE_TIPO), porTipo: () => of({}) } },
      ],
    });
    if (estadoNavegacion) vi.spyOn(TestBed.inject(Router), 'currentNavigation').mockReturnValue({ extras: { state: estadoNavegacion } } as never);
    const fixture = TestBed.createComponent(PaginaConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const instancia = <T>(tipo: new (...args: never[]) => T) => fixture.debugElement.query(By.directive(tipo)).componentInstance as T;
    return { fixture, elemento, instancia };
  }

  it('abierta: Grabar es la acción principal y escribir queda al lado, plegado', async () => {
    const { fixture, elemento, instancia } = await abrir('abierta');
    expect(instancia(NotaDeVoz).principal()).toBe(true);
    expect(elemento.querySelector('app-chat textarea')).toBeNull();
    [...elemento.querySelectorAll<HTMLButtonElement>('app-chat button')].find((b) => b.textContent!.trim() === 'Escribir')!.click();
    await fixture.whenStable();
    expect(elemento.querySelector('app-chat textarea')).not.toBeNull();
    expect(instancia(NotaDeVoz).principal()).toBe(false);
  });

  it('mientras graba no se ofrece escribir; si tocó Escribir sin querer, vuelve a Grabar', async () => {
    const { fixture, elemento, instancia } = await abrir('abierta');
    const botones = () => [...elemento.querySelectorAll<HTMLButtonElement>('app-chat button')].map((b) => b.textContent!.trim());
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll<HTMLButtonElement>('app-chat button')].find((b) => b.textContent!.trim() === texto)!.click();
      await fixture.whenStable();
    };
    await tocar('Escribir');
    await tocar('Volver a grabar');
    expect(botones()).toEqual(['Grabar', 'Escribir']);
    (instancia(NotaDeVoz) as unknown as { estado: { set(e: string): void } }).estado.set('grabando');
    await fixture.whenStable();
    expect(botones()).toEqual([expect.stringContaining('Detener')]);
  });

  it('cerrada: la caja de notas posteriores está a la vista y Grabar no es la principal', async () => {
    const { elemento, instancia } = await abrir('cerrada');
    expect(elemento.querySelector('app-chat textarea')).not.toBeNull();
    expect(instancia(NotaDeVoz).principal()).toBe(false);
  });

  it('en vivo, adjuntar, sugerencias, faltantes y pendientes van en "Más opciones", con las cantidades a la vista', async () => {
    const { elemento } = await abrir('abierta');
    const mas = elemento.querySelector<HTMLDetailsElement>('details.mas-opciones')!;
    expect(mas.open).toBe(false);
    expect(mas.querySelector('summary')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Más opciones 6 secciones faltan · 2 pendientes');
    for (const pieza of ['app-faltantes', 'app-pendientes', 'app-en-vivo', 'app-adjuntar', 'app-sugerencias']) expect(mas.querySelector(pieza)).not.toBeNull();
  });

  it('con el modo en vivo grabando, "Más opciones" queda abierto y salir de la página pregunta', async () => {
    const { fixture, elemento, instancia } = await abrir('abierta');
    expect(fixture.componentInstance.grabando()).toBe(false);
    instancia(EnVivo).activa.emit(true);
    await fixture.whenStable();
    expect(elemento.querySelector<HTMLDetailsElement>('details.mas-opciones')!.open).toBe(true);
    expect(fixture.componentInstance.grabando()).toBe(true);
  });

  it('si la consulta se abrió sin quedar unida a la cita, lo avisa aparte', async () => {
    const { elemento } = await abrir('abierta', { aviso: 'La consulta se abrió, pero no quedó unida a la cita de la agenda.' });
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('no quedó unida a la cita');
  });

  it('"Cambiar datos" está solo mientras está abierta', async () => {
    const { elemento } = await abrir('abierta');
    expect(elemento.querySelector('app-cambiar-datos summary')!.textContent!.trim()).toBe('Cambiar datos');
    TestBed.resetTestingModule();
    const cerrada = await abrir('cerrada');
    expect(cerrada.elemento.querySelector('app-cambiar-datos')).toBeNull();
  });
});

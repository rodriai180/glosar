import { AdjuntosService } from '../adjuntos/adjuntos.service';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { ClaveService } from '../cifrado/clave.service';
import { GuiasService } from '../guias/guias.service';
import { EnVivo } from '../voz/en-vivo';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { RegistroService } from '../registro/registro.service';
import { Barra } from '../shared/barra';
import { NotaDeVoz } from '../voz/nota-de-voz';
import { PaginaConsulta } from './consulta';
import { ConsultasService } from './consultas.service';
import { PendientesService } from './pendientes.service';

describe('PaginaConsulta', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const consultas = { consulta: vi.fn(), mensajes: () => of([]), enviarMensaje: vi.fn(), marcarSecciones: vi.fn() };
  const pendientes = { pendientes: () => of([]), crear: vi.fn(), cerrar: vi.fn() };
  const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
  const registro = { registrar: vi.fn() };

  async function abrir(estado: 'abierta' | 'cerrada', informe: unknown = null, extra: object = {}) {
    consultas.consulta.mockReturnValue(of({ fecha, tipo: 'Control', motivo: 'Dolor lumbar', estado, cerrada: estado === 'cerrada' ? fecha : null, informe, ...extra }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ConsultasService, useValue: consultas }, { provide: IaService, useValue: {} }, { provide: RegistroService, useValue: registro }, { provide: PendientesService, useValue: pendientes }, { provide: AdjuntosService, useValue: { adjuntos: () => of([]) } }, { provide: PacientesService, useValue: {} }, { provide: ClaveService, useValue: {} }, { provide: GuiasService, useValue: {} }],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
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
    registro.registrar.mockReset().mockResolvedValue(undefined);
  });

  it('abrir la consulta queda en el registro de accesos', async () => {
    await abrir('abierta');
    expect(registro.registrar).toHaveBeenCalledExactlyOnceWith('ver', 'consulta', 'co', 'pa');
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
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co', 'cerrar'], { queryParams: { generar: 1 } });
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

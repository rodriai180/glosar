import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of, throwError } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { inicioDeSemana, sumarDias } from '../shared/fechas';
import { Agenda } from './agenda';
import { CitasService } from './citas.service';
import { GoogleCalendarService } from './google-calendar.service';

describe('Agenda', () => {
  const hoy = new Date(new Date().setHours(0, 0, 0, 0));
  const alas = (hora: number) => new Date(new Date(hoy).setHours(hora));
  const cita = (id: string, hora: number, extra: object = {}) => ({
    id,
    ownerId: 'm1',
    pacienteId: 'pa',
    inicio: Timestamp.fromDate(alas(hora)),
    duracionMinutos: 30,
    consultaId: null,
    googleEventId: null,
    ...extra,
  });
  const citas = { citas: vi.fn(), crear: vi.fn(), mover: vi.fn(), cancelar: vi.fn(), sincronizarPendientes: vi.fn() };
  const pacientes = { pacientes: vi.fn() };
  const orden: string[] = [];
  const google = { configurado: true, listo: () => true, conectado: vi.fn(), conectar: vi.fn(), cargar: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CitasService, useValue: citas },
        { provide: GoogleCalendarService, useValue: google },
        { provide: PacientesService, useValue: pacientes },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Agenda);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = async (texto: string, dentro: ParentNode = elemento) => {
      [...dentro.querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!.click();
      await fixture.whenStable();
    };
    return { fixture, elemento, tocar, navegar };
  }

  // Las 10 de la mañana: la cita de las 9 ya pasó y la próxima es la de las 11
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: alas(10) }));
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    orden.length = 0;
    citas.citas.mockReset().mockReturnValue(of([cita('c1', 9, { consultaId: 'co1', googleEventId: 'ev1' }), cita('c2', 11)]));
    pacientes.pacientes.mockReset().mockReturnValue(of([{ id: 'pa', nombre: 'Ana Pérez' }, { id: 'pb', nombre: 'Juan Gómez' }]));
    citas.crear.mockReset().mockResolvedValue('nueva');
    citas.mover.mockReset().mockImplementation(async () => void orden.push('mover'));
    citas.cancelar.mockReset().mockResolvedValue(undefined);
    citas.sincronizarPendientes.mockReset().mockResolvedValue(undefined);
    google.conectado.mockReset().mockReturnValue(false);
    google.conectar.mockReset().mockImplementation(async () => void orden.push('conectar'));
  });

  it('abre en hoy, con la hora y el paciente de cada cita, y avisa cuáles no están en Google Calendar', async () => {
    const { elemento } = await abrir();
    expect(citas.citas).toHaveBeenCalledWith(hoy, sumarDias(hoy, 1));
    const items = [...elemento.querySelectorAll('.citas li')].map((li) => [li.querySelector('.hora')!.textContent, li.querySelector('.paciente')!.textContent, li.querySelector('.secundario')!.textContent]);
    expect(items).toEqual([
      ['09:00', 'Ana Pérez', '30 min'],
      ['11:00', 'Ana Pérez', '30 min · Todavía no está en Google Calendar'],
    ]);
  });

  it('se destaca solo "Abrir consulta" de la próxima cita; Mover y Cancelar quedan en segundo plano', async () => {
    const { elemento, tocar } = await abrir();
    const botones = () => [...elemento.querySelectorAll('.citas li')].map((li) => [...li.querySelectorAll('button')].map((b) => [b.textContent!.trim(), b.className]));
    const otras = [['Mover', 'discreto'], ['Cancelar cita', 'discreto']];
    expect(botones()).toEqual([[['Abrir consulta', 'boton-secundario'], ...otras], [['Abrir consulta', 'boton'], ...otras]]);
    await tocar('Semana');
    expect(elemento.querySelectorAll('.citas .boton')).toHaveLength(1);
  });

  it('una cita en curso sigue siendo la destacada hasta que termina', async () => {
    vi.setSystemTime(new Date(new Date(hoy).setHours(9, 20)));
    const { elemento } = await abrir();
    expect(elemento.querySelector('.citas .boton')!.closest('li')!.textContent).toContain('09:00');
  });

  it('un día sin citas ofrece agendar una, para ese día', async () => {
    citas.citas.mockReturnValue(of([]));
    const { elemento, tocar } = await abrir();
    elemento.querySelector<HTMLButtonElement>('[aria-label=Siguiente]')!.click();
    await tocar('Agendar una cita');
    expect(elemento.querySelector<HTMLInputElement>('input[formControlName=inicio]')!.value).toBe(`${sumarDias(hoy, 1).toLocaleDateString('sv')}T09:00`);
  });

  it('sin conexión, un día vacío no se da por libre', async () => {
    citas.citas.mockReturnValue(of([]));
    const { fixture, elemento } = await abrir();
    window.dispatchEvent(new Event('offline'));
    await fixture.whenStable();
    expect(elemento.textContent).toContain('Sin conexión. Se ve cuando vuelva la señal.');
    expect(elemento.textContent).not.toContain('Sin citas.');
    window.dispatchEvent(new Event('online'));
    await fixture.whenStable();
    expect(elemento.textContent).toContain('Sin citas.');
  });

  it('si no se puede cancelar una cita, el error queda en esa cita', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    citas.cancelar.mockRejectedValue(new Error('sin red'));
    const { elemento, tocar } = await abrir();
    const [primera, segunda] = elemento.querySelectorAll('.citas li');
    await tocar('Cancelar cita', segunda);
    await tocar('Sí, cancelar', segunda);
    expect(segunda.querySelector('[role=alert]')!.textContent).toContain('No se pudo cancelar la cita.');
    expect(primera.querySelector('[role=alert]')).toBeNull();
  });

  it('si no se pueden leer las citas lo dice y deja reintentar', async () => {
    citas.citas.mockReturnValue(throwError(() => new Error('sin red')));
    const { elemento, tocar } = await abrir();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudieron cargar las citas.');
    expect(elemento.textContent).not.toContain('Cargando...');
    citas.citas.mockReturnValue(of([]));
    await tocar('Reintentar');
    expect(elemento.textContent).toContain('Sin citas.');
  });

  it('si no se pueden leer los pacientes lo dice, las citas siguen y Reintentar trae los nombres', async () => {
    pacientes.pacientes.mockReturnValueOnce(throwError(() => new Error('sin red')));
    const { elemento, tocar } = await abrir();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudieron cargar los nombres de los pacientes.');
    expect(elemento.textContent).toContain('Abrir consulta');
    await tocar('Reintentar');
    expect(elemento.querySelector('.paciente')!.textContent).toBe('Ana Pérez');
  });

  it('la vista de semana pide de lunes a lunes y muestra los siete días', async () => {
    const { elemento, tocar } = await abrir();
    await tocar('Semana');
    expect(citas.citas).toHaveBeenLastCalledWith(inicioDeSemana(hoy), sumarDias(inicioDeSemana(hoy), 7));
    expect(elemento.querySelectorAll('h2').length).toBe(7);
  });

  it('desde una cita se abre su consulta, o se abre una nueva con la fecha de la cita', async () => {
    const { elemento, tocar, navegar } = await abrir();
    const [primera, segunda] = elemento.querySelectorAll('.citas li');
    await tocar('Abrir consulta', primera);
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1']);
    await tocar('Abrir consulta', segunda);
    expect(navegar).toHaveBeenLastCalledWith(['/pacientes', 'pa', 'consultas', 'nueva'], {
      queryParams: { cita: 'c2', fecha: `${alas(11).toLocaleDateString('sv')}T11:00` },
    });
  });

  it('mover una cita que está en Google conecta primero si hace falta', async () => {
    const { elemento, tocar } = await abrir();
    const primera = elemento.querySelectorAll('.citas li')[0];
    await tocar('Mover', primera);
    const input = primera.querySelector<HTMLInputElement>('input[type=datetime-local]')!;
    input.value = `${alas(9).toLocaleDateString('sv')}T15:30`;
    await tocar('Guardar', primera);
    expect(orden).toEqual(['conectar', 'mover']);
    expect(citas.mover).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }), new Date(new Date(hoy).setHours(15, 30)));
  });

  it('cancelar pide confirmación', async () => {
    const { elemento, tocar } = await abrir();
    const segunda = elemento.querySelectorAll('.citas li')[1];
    await tocar('Cancelar cita', segunda);
    expect(citas.cancelar).not.toHaveBeenCalled();
    await tocar('Sí, cancelar', segunda);
    expect(citas.cancelar).toHaveBeenCalledWith(expect.objectContaining({ id: 'c2' }));
    expect(google.conectar).not.toHaveBeenCalled();
  });

  it('el formulario aparece al tocar "Nueva cita" y agenda una cita para el paciente elegido', async () => {
    const { fixture, elemento, tocar } = await abrir();
    expect(elemento.querySelector('form')).toBeNull();
    await tocar('Nueva cita');
    const select = elemento.querySelector<HTMLSelectElement>('select[formControlName=pacienteId]')!;
    select.value = 'pb';
    select.dispatchEvent(new Event('change'));
    const inicio = elemento.querySelector<HTMLInputElement>('input[formControlName=inicio]')!;
    inicio.value = '2027-01-05T10:00';
    inicio.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(citas.crear).toHaveBeenCalledWith({ pacienteId: 'pb', inicio: new Date(2027, 0, 5, 10), duracionMinutos: 30 });
    expect(elemento.querySelector('form')).toBeNull();
  });

  it('al conectar Google Calendar envía las citas pendientes', async () => {
    const { tocar } = await abrir();
    await tocar('Conectar Google Calendar');
    expect(google.conectar).toHaveBeenCalled();
    expect(citas.sincronizarPendientes).toHaveBeenCalled();
  });
});

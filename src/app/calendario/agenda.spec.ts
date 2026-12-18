import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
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
    pacienteNombre: 'Ana Pérez',
    inicio: Timestamp.fromDate(alas(hora)),
    duracionMinutos: 30,
    consultaId: null,
    googleEventId: null,
    ...extra,
  });
  const citas = { citas: vi.fn(), crear: vi.fn(), mover: vi.fn(), cancelar: vi.fn(), sincronizarPendientes: vi.fn() };
  const orden: string[] = [];
  const google = { configurado: true, listo: () => true, conectado: vi.fn(), conectar: vi.fn(), cargar: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CitasService, useValue: citas },
        { provide: GoogleCalendarService, useValue: google },
        { provide: PacientesService, useValue: { pacientes: () => of([{ id: 'pa', nombre: 'Ana Pérez' }, { id: 'pb', nombre: 'Juan Gómez' }]) } },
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

  beforeEach(() => {
    orden.length = 0;
    citas.citas.mockReset().mockReturnValue(of([cita('c1', 9, { consultaId: 'co1', googleEventId: 'ev1' }), cita('c2', 11)]));
    citas.crear.mockReset().mockResolvedValue('nueva');
    citas.mover.mockReset().mockImplementation(async () => void orden.push('mover'));
    citas.cancelar.mockReset().mockResolvedValue(undefined);
    citas.sincronizarPendientes.mockReset().mockResolvedValue(undefined);
    google.conectado.mockReset().mockReturnValue(false);
    google.conectar.mockReset().mockImplementation(async () => void orden.push('conectar'));
  });

  it('muestra las citas del día y avisa cuáles no están en Google Calendar', async () => {
    const { elemento } = await abrir();
    expect(citas.citas).toHaveBeenCalledWith(hoy, sumarDias(hoy, 1));
    const items = [...elemento.querySelectorAll('.citas li')].map((li) => li.querySelector('div')!.textContent!.replace(/\s+/g, ' ').trim());
    expect(items).toEqual(['09:00 Ana Pérez (30 min)', '11:00 Ana Pérez (30 min, sin sincronizar)']);
  });

  it('la vista de semana pide de lunes a lunes y muestra los siete días', async () => {
    const { elemento, tocar } = await abrir();
    await tocar('Semana');
    expect(citas.citas).toHaveBeenLastCalledWith(inicioDeSemana(hoy), sumarDias(inicioDeSemana(hoy), 7));
    expect(elemento.querySelectorAll('h2').length).toBe(8); // siete días y "Nueva cita"
  });

  it('desde una cita se abre su consulta, o se inicia una nueva con la fecha de la cita', async () => {
    const { elemento, tocar, navegar } = await abrir();
    const [primera, segunda] = elemento.querySelectorAll('.citas li');
    await tocar('Abrir consulta', primera);
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1']);
    await tocar('Iniciar consulta', segunda);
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
    await tocar('Cancelar', segunda);
    expect(citas.cancelar).not.toHaveBeenCalled();
    await tocar('Sí, cancelar', segunda);
    expect(citas.cancelar).toHaveBeenCalledWith(expect.objectContaining({ id: 'c2' }));
    expect(google.conectar).not.toHaveBeenCalled();
  });

  it('agenda una cita para el paciente elegido', async () => {
    const { fixture, elemento } = await abrir();
    const select = elemento.querySelector<HTMLSelectElement>('select[formControlName=pacienteId]')!;
    select.value = 'pb';
    select.dispatchEvent(new Event('change'));
    const inicio = elemento.querySelector<HTMLInputElement>('input[formControlName=inicio]')!;
    inicio.value = '2027-01-05T10:00';
    inicio.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(citas.crear).toHaveBeenCalledWith({ pacienteId: 'pb', pacienteNombre: 'Juan Gómez', inicio: new Date(2027, 0, 5, 10), duracionMinutos: 30 });
  });

  it('al conectar Google Calendar envía las citas pendientes', async () => {
    const { tocar } = await abrir();
    await tocar('Conectar Google Calendar');
    expect(google.conectar).toHaveBeenCalled();
    expect(citas.sincronizarPendientes).toHaveBeenCalled();
  });
});

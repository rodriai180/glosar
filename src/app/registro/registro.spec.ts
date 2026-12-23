import { formatDate } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of, throwError } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { descripcion, Registro } from './registro';
import { RegistroService } from './registro.service';

describe('Registro', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const entrada = (id: string, accion: string, entidad: string, pacienteId: string | null, usuarioId = 'm1') => ({
    id,
    ownerId: 'm1',
    usuarioId,
    accion,
    entidad,
    entidadId: id,
    pacienteId,
    fecha,
  });
  const registro = { entradas: vi.fn() };
  const pacientes = { pacientes: vi.fn() };

  async function abrir(paciente?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: RegistroService, useValue: registro },
        { provide: PacientesService, useValue: pacientes },
        { provide: Auth, useValue: { currentUser: { uid: 'm1' } } },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Registro);
    if (paciente) fixture.componentRef.setInput('paciente', paciente);
    await fixture.whenStable();
    return { elemento: fixture.nativeElement as HTMLElement, navegar };
  }

  beforeEach(() => {
    pacientes.pacientes.mockReset().mockReturnValue(of([{ id: 'pa', nombre: 'Ana Pérez' }, { id: 'pb', nombre: 'Juan Gómez' }]));
    registro.entradas.mockReset().mockReturnValue(of([entrada('e1', 'ver', 'paciente', 'pa'), entrada('e2', 'cerrar', 'consulta', 'pa', 'otro'), entrada('e3', 'crear', 'plantilla', null)]));
  });

  it('si fallan los pacientes, la lista se ve igual; si falla todo, el error se ve', async () => {
    pacientes.pacientes.mockReturnValue(throwError(() => new Error('cuota')));
    expect((await abrir()).elemento.querySelectorAll('.registro li')).toHaveLength(3);
    TestBed.resetTestingModule();
    registro.entradas.mockReturnValue(throwError(() => new Error('cuota')));
    expect((await abrir()).elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo cargar el registro.');
  });

  it('describe cada acción', () => {
    expect(descripcion({ accion: 'ver', entidad: 'paciente', usuarioId: 'm1' }, 'm1')).toBe('Abriste el paciente');
    expect(descripcion({ accion: 'editar', entidad: 'consulta', usuarioId: 'm1' }, 'm1')).toBe('Modificaste una consulta');
    expect(descripcion({ accion: 'borrar', entidad: 'plantilla', usuarioId: 'otro' }, 'm1')).toBe('otro: Borró una plantilla');
  });

  it('muestra quién hizo qué y cuándo, con el nombre del paciente', async () => {
    const { elemento } = await abrir();
    expect(registro.entradas).toHaveBeenCalledWith(null);
    const items = [...elemento.querySelectorAll('.registro li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(items).toEqual([
      '10:30 Abriste el paciente Ana Pérez',
      '10:30 otro: Cerró una consulta Ana Pérez',
      '10:30 Creaste una plantilla',
    ]);
  });

  it('agrupa por día, y lo recién guardado, todavía sin fecha, va en hoy', async () => {
    const ayer = { ...entrada('e4', 'ver', 'paciente', 'pb'), fecha: Timestamp.fromDate(new Date(2026, 11, 17, 9, 0)) };
    registro.entradas.mockReturnValue(of([{ ...entrada('e0', 'ver', 'paciente', 'pa'), fecha: null }, entrada('e1', 'ver', 'paciente', 'pa'), entrada('e2', 'cerrar', 'consulta', 'pa'), ayer]));
    const { elemento } = await abrir();
    const hoy = formatDate(new Date(), 'dd/MM/yyyy', 'en-US');
    expect([...elemento.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([hoy, '18/12/2026', '17/12/2026']);
    expect([...elemento.querySelectorAll('.registro')].map((ul) => ul.children.length)).toEqual([1, 2, 1]);
  });

  it('si no carga, lo dice y Reintentar lo recupera', async () => {
    registro.entradas.mockReturnValueOnce(throwError(() => new Error('sin permiso')));
    const { elemento } = await abrir();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo cargar el registro.');
    [...elemento.querySelectorAll('button')].find((b) => b.textContent === 'Reintentar')!.click();
    await vi.waitFor(() => expect(elemento.querySelectorAll('.registro li')).toHaveLength(3));
  });

  it('filtra por el paciente de la dirección y al elegir otro cambia la dirección', async () => {
    const { elemento, navegar } = await abrir('pa');
    expect(registro.entradas).toHaveBeenCalledWith('pa');
    const select = elemento.querySelector('select')!;
    expect(select.value).toBe('pa');
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(navegar).toHaveBeenCalledWith([], { queryParams: { paciente: null } });
  });
});

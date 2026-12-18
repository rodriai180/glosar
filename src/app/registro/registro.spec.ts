import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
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

  async function abrir(paciente?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: RegistroService, useValue: registro },
        { provide: PacientesService, useValue: { pacientes: () => of([{ id: 'pa', nombre: 'Ana Pérez' }, { id: 'pb', nombre: 'Juan Gómez' }]) } },
        { provide: Auth, useValue: { currentUser: { uid: 'm1' } } },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Registro);
    if (paciente) fixture.componentRef.setInput('paciente', paciente);
    await fixture.whenStable();
    return { elemento: fixture.nativeElement as HTMLElement, navegar };
  }

  beforeEach(() =>
    registro.entradas
      .mockReset()
      .mockReturnValue(of([entrada('e1', 'ver', 'paciente', 'pa'), entrada('e2', 'cerrar', 'consulta', 'pa', 'otro'), entrada('e3', 'crear', 'plantilla', null)])),
  );

  it('describe cada acción', () => {
    expect(descripcion({ accion: 'ver', entidad: 'paciente' })).toBe('Abrió el paciente');
    expect(descripcion({ accion: 'editar', entidad: 'consulta' })).toBe('Modificó una consulta');
    expect(descripcion({ accion: 'borrar', entidad: 'plantilla' })).toBe('Borró una plantilla');
  });

  it('muestra quién hizo qué y cuándo, con el nombre del paciente', async () => {
    const { elemento } = await abrir();
    expect(registro.entradas).toHaveBeenCalledWith(null);
    const items = [...elemento.querySelectorAll('.registro li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(items).toEqual([
      '18/12/2026 10:30 Vos: Abrió el paciente Ana Pérez',
      '18/12/2026 10:30 otro: Cerró una consulta Ana Pérez',
      '18/12/2026 10:30 Vos: Creó una plantilla',
    ]);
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

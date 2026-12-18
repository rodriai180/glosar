import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ListaPacientes } from './lista-pacientes';
import { PacientesService } from './pacientes.service';

describe('ListaPacientes', () => {
  async function crear(pacientes: { id: string; nombre: string; documento: string }[]) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PacientesService, useValue: { pacientes: () => of(pacientes) } }],
    });
    const fixture = TestBed.createComponent(ListaPacientes);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const buscar = async (texto: string) => {
      const input = elemento.querySelector('input')!;
      input.value = texto;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      return [...elemento.querySelectorAll('li')].map((li) => (li.querySelector('strong') ?? li).textContent!.trim());
    };
    return { elemento, buscar };
  }

  const datos = [
    { id: '1', nombre: 'José Martínez', documento: '3.210.987-6' },
    { id: '2', nombre: 'María López', documento: '1.234.567-8' },
  ];

  it('filtra mientras se escribe, por nombre o documento', async () => {
    const { buscar } = await crear(datos);
    expect(await buscar('jose')).toEqual(['José Martínez']);
    expect(await buscar('maria lopez')).toEqual(['María López']);
    expect(await buscar('12345678')).toEqual(['María López']);
    expect(await buscar('')).toHaveLength(2);
  });

  it('sin coincidencias muestra "Sin resultados."', async () => {
    const { buscar } = await crear(datos);
    expect(await buscar('gonzalez')).toEqual(['Sin resultados.']);
  });

  it('sin pacientes muestra que todavía no hay', async () => {
    const { elemento } = await crear([]);
    expect(elemento.querySelector('li')?.textContent?.trim()).toBe('Todavía no hay pacientes.');
  });
});

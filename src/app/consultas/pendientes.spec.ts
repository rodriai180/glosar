import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { Pendientes } from './pendientes';
import { PendientesService } from './pendientes.service';

describe('Pendientes', () => {
  const pendiente = (id: string, consultaOrigenId: string, estado = 'pendiente', autor = 'medica') => ({ id, texto: `Pendiente ${id}`, autor, consultaOrigenId, estado, consultaCierreId: null });
  const lista = new BehaviorSubject([pendiente('p1', 'anterior'), pendiente('p2', 'anterior', 'hecho'), pendiente('p3', 'co', 'pendiente', 'ia')]);
  const servicio = { pendientes: () => lista, crear: vi.fn(), cerrar: vi.fn() };

  async function abrir(abierta = true) {
    TestBed.configureTestingModule({ providers: [{ provide: PendientesService, useValue: servicio }] });
    const fixture = TestBed.createComponent(Pendientes);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    fixture.componentRef.setInput('abierta', abierta);
    await fixture.whenStable();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    servicio.crear.mockReset().mockResolvedValue(undefined);
    servicio.cerrar.mockReset().mockResolvedValue(undefined);
  });

  it('muestra los pendientes abiertos de consultas anteriores y los marca hechos en esta consulta', async () => {
    const { elemento } = await abrir();
    const anteriores = elemento.querySelector('section.pendientes')!;
    expect(anteriores.textContent).toContain('Pendiente p1');
    expect(anteriores.textContent).not.toContain('Pendiente p2');
    anteriores.querySelector('button')!.click();
    expect(servicio.cerrar).toHaveBeenCalledWith('pa', 'p1', 'hecho', 'co');
  });

  it('los de esta consulta quedan para la próxima; la médica agrega uno a mano', async () => {
    const { fixture, elemento } = await abrir();
    expect(elemento.querySelector('details summary')!.textContent).toContain('Para la próxima consulta (1)');
    expect(elemento.querySelector('details li')!.textContent).toContain('Pendiente p3 (del dictado)');
    const input = elemento.querySelector('input')!;
    input.value = ' Pedir ecografía ';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(servicio.crear).toHaveBeenCalledWith('pa', 'co', 'Pedir ecografía', 'medica');
  });

  it('en una consulta cerrada no aparecen los de consultas anteriores', async () => {
    const { elemento } = await abrir(false);
    expect(elemento.querySelector('section.pendientes')).toBeNull();
  });
});

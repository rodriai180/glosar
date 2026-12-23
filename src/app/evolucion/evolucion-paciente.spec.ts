import { AdjuntosService } from '../adjuntos/adjuntos.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of, throwError } from 'rxjs';
import { RegistroService } from '../registro/registro.service';
import { EvolucionPaciente } from './evolucion-paciente';
import { EvolucionService } from './evolucion.service';

describe('EvolucionPaciente', () => {
  const creado = Timestamp.fromDate(new Date(2026, 0, 1));
  const medicacion = [
    { id: 'm1', tipo: 'inicio', farmaco: 'Loratadina', dosis: '10 mg', farmacoAnterior: null, dosisAnterior: null, fecha: '2026-01-10', motivo: null, consultaId: 'c1', creado, anulado: false },
    { id: 'm2', tipo: 'cambio', farmaco: 'Fexofenadina', dosis: '180 mg', farmacoAnterior: 'Loratadina', dosisAnterior: '10 mg', fecha: '2026-06-01', motivo: 'Somnolencia', consultaId: 'c2', creado, anulado: false },
    { id: 'm3', tipo: 'inicio', farmaco: 'Metformina', dosis: null, farmacoAnterior: null, dosisAnterior: null, fecha: '2026-02-01', motivo: null, consultaId: 'c1', creado, anulado: true },
  ];
  const paraclinica = [
    { id: 'r1', tipo: 'resultado', estudio: 'HbA1c', valor: 7.8, unidad: '%', fecha: '2026-01-05', consultaId: 'c1', adjuntoId: null, creado, anulado: false },
    { id: 'r2', tipo: 'resultado', estudio: 'HbA1c', valor: 7.1, unidad: '%', fecha: '2026-05-20', consultaId: 'c2', adjuntoId: null, creado, anulado: false },
  ];
  const consultas = [
    { id: 'c2', fecha: Timestamp.fromDate(new Date(2026, 5, 1, 10)) },
    { id: 'c1', fecha: Timestamp.fromDate(new Date(2026, 0, 10, 10)) },
  ];
  const servicio = { medicacion: () => of(medicacion), paraclinica: () => of(paraclinica), anular: vi.fn() };

  async function abrir(falla = false) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: EvolucionService, useValue: falla ? { ...servicio, medicacion: () => throwError(() => new Error('sin red')) } : servicio }, { provide: AdjuntosService, useValue: { adjuntos: () => of([]) } }, { provide: RegistroService, useValue: {} }] });
    const fixture = TestBed.createComponent(EvolucionPaciente);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultas', consultas);
    await fixture.whenStable();
    return { fixture, elemento: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => servicio.anular.mockReset().mockResolvedValue(undefined));

  it('muestra la medicación a una fecha, con el motivo y la consulta de origen', async () => {
    const { fixture, elemento } = await abrir();
    const vigentes = () => [...elemento.querySelectorAll('.vigentes li')].map((li) => [...li.children].map((c) => c.textContent!.trim()).join(' | '));
    expect(vigentes()).toEqual(['Fexofenadina 180 mg | Desde 01/06/2026 · Somnolencia | Consulta del 01/06/2026']);
    expect(elemento.querySelector('.vigentes a')!.getAttribute('href')).toBe('/pacientes/pa/consultas/c2');

    const fecha = elemento.querySelector<HTMLInputElement>('input[type=date]')!;
    fecha.value = '2026-03-01';
    fecha.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(vigentes()).toEqual(['Loratadina 10 mg | Desde 10/01/2026 | Consulta del 10/01/2026']);
  });

  it('T2: la medicación en la fecha de una consulta está a un toque (hoy y las fechas de las consultas)', async () => {
    const { fixture, elemento } = await abrir();
    const fechas = [...elemento.querySelectorAll<HTMLButtonElement>('.fechas button')];
    expect(fechas.map((b) => b.textContent!.trim())).toEqual(['Hoy', '01/06/2026', '10/01/2026']);
    expect(fechas[0].getAttribute('aria-pressed')).toBe('true');
    fechas[2].click();
    await fixture.whenStable();
    expect(elemento.querySelector('.vigentes li strong')!.textContent).toBe('Loratadina 10 mg');
    expect(fechas[2].getAttribute('aria-pressed')).toBe('true');
    expect(fechas[2].className).toBe('boton');
  });

  it('lista los cambios (los anulados, marcados y sin botón) y la paraclínica con su gráfico', async () => {
    const { elemento } = await abrir();
    const movimientos = [...elemento.querySelectorAll('.movimientos li')];
    expect(movimientos.map((li) => li.querySelector('strong')!.textContent)).toEqual([
      '01/06/2026 · Cambio de Loratadina 10 mg a Fexofenadina 180 mg',
      '01/02/2026 · Inicio de Metformina',
      '10/01/2026 · Inicio de Loratadina 10 mg',
    ]);
    expect(movimientos[1].classList).toContain('anulado');
    expect(movimientos[1].querySelector('button')).toBeNull();
    expect(elemento.querySelectorAll('.resultados li')).toHaveLength(2);
    expect(elemento.querySelector('app-grafico polyline')!.getAttribute('points')!.split(' ')).toHaveLength(2);
  });

  it('si la medicación no carga lo dice, sin mostrar listas vacías', async () => {
    const { elemento } = await abrir(true);
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo cargar la evolución.');
    expect(elemento.textContent).not.toContain('Sin medicación registrada');
  });

  it('anula un registro después de confirmar', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { fixture, elemento } = await abrir();
    elemento.querySelector<HTMLButtonElement>('.movimientos li button')!.click();
    await fixture.whenStable();
    expect(servicio.anular).toHaveBeenCalledWith('pa', 'medicacion', expect.objectContaining({ id: 'm2', consultaId: 'c2' }));
  });
});

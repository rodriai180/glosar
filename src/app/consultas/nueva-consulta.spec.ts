import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CitasService } from '../calendario/citas.service';
import { ConsultasService } from './consultas.service';
import { NuevaConsulta } from './nueva-consulta';

describe('NuevaConsulta', () => {
  it('desde una cita toma su fecha y queda vinculada a ella', async () => {
    const consultas = { crear: vi.fn().mockResolvedValue('co1') };
    const citas = { vincularConsulta: vi.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ConsultasService, useValue: consultas }, { provide: CitasService, useValue: citas }],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NuevaConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('cita', 'c2');
    fixture.componentRef.setInput('fecha', '2026-12-22T11:00');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector<HTMLInputElement>('input[type=datetime-local]')!.value).toBe('2026-12-22T11:00');

    const motivo = elemento.querySelector('textarea')!;
    motivo.value = 'Control de presión';
    motivo.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await vi.waitFor(() => expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co1']));
    expect(consultas.crear).toHaveBeenCalledWith('pa', { fecha: new Date(2026, 11, 22, 11), tipo: 'Control', motivo: 'Control de presión' });
    expect(citas.vincularConsulta).toHaveBeenCalledWith('c2', 'pa', 'co1');
  });
});

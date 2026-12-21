import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PacientesService } from '../pacientes/pacientes.service';
import { Seudonimos } from '../shared/seudonimos';
import { GuiasService } from './guias.service';
import { Sugerencias } from './sugerencias';

describe('Sugerencias', () => {
  const seudonimos = new Seudonimos();
  const guias = { sugerir: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        { provide: GuiasService, useValue: guias },
        { provide: PacientesService, useValue: { seudonimos: () => of(seudonimos) } },
      ],
    });
    const fixture = TestBed.createComponent(Sugerencias);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consulta', 'Control de presión. PA 150/90.');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    elemento.querySelector('button')!.click();
    await fixture.whenStable();
    return elemento;
  }

  beforeEach(() => guias.sugerir.mockReset());

  it('se piden con el botón y cada una va marcada con su guía', async () => {
    guias.sugerir.mockResolvedValue([{ texto: 'Meta de presión menor a 130/80.', guia: 'Hipertensión', cita: 'Hipertensión (ESC, 2026), sección "Metas"' }]);
    const elemento = await abrir();
    expect(guias.sugerir).toHaveBeenCalledExactlyOnceWith('Control de presión. PA 150/90.', seudonimos);
    expect(elemento.textContent).toContain('Sugerencia según Hipertensión');
    expect(elemento.textContent).toContain('Hipertensión (ESC, 2026), sección "Metas"');
  });

  it('sin sugerencias de las guías, lo dice', async () => {
    guias.sugerir.mockResolvedValue([]);
    expect((await abrir()).textContent).toContain('Las guías cargadas no tienen sugerencias');
  });
});

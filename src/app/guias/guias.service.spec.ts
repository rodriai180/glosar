import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { Firestore } from '@angular/fire/firestore';
import { IaService } from '../ia/ia.service';
import { RegistroService } from '../registro/registro.service';
import { Seudonimos } from '../shared/seudonimos';
import { GuiaConFragmentos, LARGO_FRAGMENTO, MAX_FRAGMENTOS_GUIA, MENSAJE_GUIA_LARGA, SIN_INFORMACION } from './guias';
import { GuiasService } from './guias.service';

describe('GuiasService con la IA simulada', () => {
  const ia = { extraer: vi.fn() };
  const seudonimos = new Seudonimos();
  const hipertension: GuiaConFragmentos = {
    guia: { id: 'g', nombre: 'Hipertensión', sociedad: 'ESC', anio: 2026 },
    fragmentos: [{ orden: 0, seccion: 'Metas', texto: 'Meta de presión arterial: menor a 130/80.' }],
  };

  function servicio(guias: GuiaConFragmentos[]) {
    TestBed.configureTestingModule({
      providers: [
        { provide: Firestore, useValue: {} },
        { provide: Auth, useValue: {} },
        { provide: RegistroService, useValue: {} },
        { provide: IaService, useValue: ia },
      ],
    });
    const guiasService = TestBed.inject(GuiasService);
    vi.spyOn(guiasService, 'conFragmentos').mockResolvedValue(guias);
    return guiasService;
  }

  beforeEach(() => ia.extraer.mockReset());

  it('sin guías cargadas, la respuesta dice que no hay información y no se llama a la IA', async () => {
    expect(await servicio([]).responder('Según las guías, ¿meta de presión?', seudonimos)).toBe(SIN_INFORMACION);
    expect(ia.extraer).not.toHaveBeenCalled();
  });

  it('manda solo los fragmentos elegidos y cita guía, año y sección', async () => {
    ia.extraer.mockResolvedValue({ respuesta: 'Menor a 130/80.', fragmentos: [1] });
    const respuesta = await servicio([hipertension]).responder('Según las guías, ¿meta de presión arterial?', seudonimos);
    expect(ia.extraer.mock.calls[0][0]).toContain('[1] Hipertensión (ESC, 2026), sección "Metas":\nMeta de presión arterial');
    expect(respuesta).toBe('Menor a 130/80.\n\nFuente: Hipertensión (ESC, 2026), sección "Metas"');
  });

  it('la respuesta sin cita se descarta', async () => {
    ia.extraer.mockResolvedValue({ respuesta: 'Menor a 120/80.', fragmentos: [] });
    expect(await servicio([hipertension]).responder('Según las guías, ¿meta de presión arterial?', seudonimos)).toBe(SIN_INFORMACION);
  });

  it('una guía de más fragmentos de los que entran en un lote se rechaza con un mensaje claro', async () => {
    const texto = Array.from({ length: MAX_FRAGMENTOS_GUIA + 1 }, () => 'a'.repeat(LARGO_FRAGMENTO)).join('\n\n');
    await expect(servicio([]).crear({ nombre: 'Larga', sociedad: 'ESC', anio: 2026, especialidad: 'Cardiología' }, texto)).rejects.toThrow(MENSAJE_GUIA_LARGA);
  });

  it('las sugerencias de la consulta llevan la guía de la que salen', async () => {
    ia.extraer.mockResolvedValue({ sugerencias: [{ texto: 'Meta de presión menor a 130/80.', fragmento: 1 }, { texto: 'Sin fuente.', fragmento: 2 }] });
    const sugerencias = await servicio([hipertension]).sugerir('Control de presión arterial. PA 150/90.', seudonimos);
    expect(sugerencias).toEqual([{ texto: 'Meta de presión menor a 130/80.', guia: 'Hipertensión', cita: 'Hipertensión (ESC, 2026), sección "Metas"' }]);
  });
});

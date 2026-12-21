import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ConsultasService } from '../consultas/consultas.service';
import { EvolucionService } from '../evolucion/evolucion.service';
import { IaService, MODELO_IA } from '../ia/ia.service';
import { UsoIaService } from '../ia/uso-ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { RegistroService } from '../registro/registro.service';
import { seudonimosDe } from '../shared/seudonimos';
import historial from './ejemplos/historial.md' with { loader: 'text' };
import { ImportarService } from './importar.service';
import { separarConsultas } from './markdown';

describe('ImportarService con el modelo simulado', () => {
  const generateContent = vi.fn();
  const rosa = seudonimosDe({ nombre: 'Rosa Díaz', documento: '2.345.678-9', telefono: null, email: null, direccion: null });

  it('ninguna llamada de la importación contiene datos identificables', async () => {
    TestBed.configureTestingModule({
      providers: [
        IaService,
        { provide: MODELO_IA, useValue: { generateContent } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(0), registrar: vi.fn() } },
        { provide: PacientesService, useValue: { seudonimos: () => of(rosa) } },
        { provide: ConsultasService, useValue: {} },
        { provide: RegistroService, useValue: {} },
        { provide: EvolucionService, useValue: {} },
      ],
    });
    const { consultas } = separarConsultas(historial);
    const importador = TestBed.inject(ImportarService);
    generateContent.mockResolvedValueOnce({ response: { text: () => '{"consultas":[]}' } });
    // La IA copia el seudónimo en la plantilla: no vuelve al nombre real, porque la plantilla se guarda fuera del paciente
    generateContent.mockResolvedValueOnce({ response: { text: () => '{"nombre":"Control","tipoHistoria":"Otro","secciones":[{"titulo":"Motivo","instruccion":"Por qué viene [PACIENTE]."}]}' } });
    await importador.extraerEventos('pa', consultas);
    expect((await importador.proponerPlantilla('pa', consultas)).secciones).toEqual([{ titulo: 'Motivo', instruccion: 'Por qué viene [PACIENTE].' }]);

    const enviado = JSON.stringify(generateContent.mock.calls);
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(enviado).toContain('HbA1c');
    for (const dato of ['Rosa', 'Díaz', '2.345.678-9', '2345678']) expect(enviado).not.toContain(dato);
  });
});

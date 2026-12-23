import { of } from 'rxjs';
import { AdjuntosService } from '../adjuntos/adjuntos.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { ConId, Consulta, Paciente } from '../shared/modelo';
import { Ficha } from './ficha';
import { RegistroService } from '../registro/registro.service';
import { EvolucionService } from '../evolucion/evolucion.service';
import { HistoriaService } from './historia.service';

describe('Ficha', () => {
  const momento = (dia: number) => Timestamp.fromDate(new Date(2026, 11, dia, 10, 0));
  const paciente: Paciente = { ownerId: 'm1', nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: '1980-03-05', telefono: null, email: null, direccion: null, creado: momento(1) };
  const consulta = (id: string, dia: number, informe: string | null): ConId<Consulta> => ({
    id,
    fecha: momento(dia),
    tipo: 'Control',
    motivo: `Motivo ${id}`,
    estado: informe ? 'cerrada' : 'abierta',
    cerrada: informe ? momento(dia) : null,
    informe: informe ? { texto: informe, plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado: momento(dia) } : null,
    creado: momento(dia),
  });

  function mostrar(consultas: ConId<Consulta>[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: HistoriaService, useValue: {} }, { provide: EvolucionService, useValue: {} }, { provide: RegistroService, useValue: {} }, { provide: AdjuntosService, useValue: { adjuntos: () => of([]) } }] });
    const fixture = TestBed.createComponent(Ficha);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('paciente', paciente);
    fixture.componentRef.setInput('consultas', consultas);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('muestra los datos del paciente', () => {
    const texto = mostrar([]).querySelector('dl')!.textContent;
    expect(texto).toContain('1.234.567-8');
    expect(texto).toContain('05/03/1980');
    expect(texto).toContain('Sin dato');
  });

  it('muestra todas las consultas en el orden recibido, con su informe y el enlace para abrirlas', () => {
    const elemento = mostrar([consulta('c3', 18, null), consulta('c2', 10, 'Motivo: control\nIndicaciones: reposo'), consulta('c1', 2, 'Motivo: primera vez')]);
    const items = [...elemento.querySelectorAll('.historia > li')];
    expect(items.map((li) => li.querySelector('strong')!.textContent)).toEqual(['18/12/2026 · Control', '10/12/2026 · Control', '02/12/2026 · Control']);
    // La abierta lleva directo a continuarla
    expect(items[0].querySelector('details')).toBeNull();
    expect(items[0].querySelector('a')!.textContent).toContain('Abierta · Continuar');
    expect(items[0].querySelector('a')!.getAttribute('href')).toBe('/pacientes/pa/consultas/c3');
    expect(items[1].querySelector('app-vista-informe .texto')!.textContent!.trim()).toBe('Motivo: control\nIndicaciones: reposo');
    expect(items[2].querySelector('a')!.getAttribute('href')).toBe('/pacientes/pa/consultas/c1');
  });

  it('T2: la historia va antes que adjuntos y exportar, y un toque en la consulta abre su informe', () => {
    const elemento = mostrar([consulta('c1', 2, 'Motivo: primera vez')]);
    expect([...elemento.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Historia', 'Estudios adjuntos']);
    const detalle = elemento.querySelector('.historia details') as HTMLDetailsElement;
    expect(detalle.open).toBe(false);
    expect(detalle.querySelector('summary')!.textContent).toContain('Ver informe');
    detalle.querySelector('summary')!.click();
    expect(detalle.open).toBe(true);
    expect(detalle.querySelector('app-vista-informe')!.textContent).toContain('Motivo: primera vez');
  });

  it('sin consultas lo dice', () => {
    expect(mostrar([]).textContent).toContain('Todavía no hay consultas.');
  });
});

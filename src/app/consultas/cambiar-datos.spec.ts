import { TestBed } from '@angular/core/testing';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { PlantillasService } from '../plantillas/plantillas.service';
import { DE_TIPO, PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { CambiarDatos } from './cambiar-datos';
import { ConsultasService } from './consultas.service';

describe('CambiarDatos', () => {
  const consultas = { cambiarDatos: vi.fn() };
  // La copia guardada en la consulta ya no coincide con la plantilla original (se editó después)
  const copiaVieja = { id: 'tipo-vgi', nombre: 'VGI de cuando se abrió', secciones: [] };
  const consulta = { id: 'co', fecha: Timestamp.fromDate(new Date(2026, 11, 22, 9)), tipo: 'Control' as const, tipoHistoria: 'Geriatría (VGI)' as const, plantilla: copiaVieja, motivo: '', estado: 'abierta' as const, cerrada: null, informe: null, creado: Timestamp.now() };

  async function abrir(servicio: object = consultas) {
    TestBed.configureTestingModule({
      providers: [
        { provide: ConsultasService, useValue: servicio },
        { provide: PlantillasService, useValue: { plantillas: () => of(DE_TIPO), porTipo: () => of(Object.fromEntries(DE_TIPO.map((p) => [p.tipoHistoria, p.id]))) } },
      ],
    });
    const fixture = TestBed.createComponent(CambiarDatos);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consulta', consulta);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const campo = <T extends HTMLElement>(nombre: string) => elemento.querySelector<T>(`[formControlName=${nombre}]`)!;
    const cambiar = async (nombre: string, valor: string) => {
      const c = campo<HTMLInputElement>(nombre);
      c.value = valor;
      c.dispatchEvent(new Event(c.tagName === 'SELECT' ? 'change' : 'input'));
      await fixture.whenStable();
    };
    const guardar = async () => {
      elemento.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
    };
    return { elemento, campo, cambiar, guardar };
  }

  beforeEach(() => consultas.cambiarDatos.mockReset().mockResolvedValue(undefined));

  it('viene plegado y con los datos de la consulta', async () => {
    const { elemento, campo } = await abrir();
    expect(elemento.querySelector('details')!.open).toBe(false);
    expect(campo<HTMLInputElement>('fecha').value).toBe('2026-12-22T09:00');
    expect(campo<HTMLSelectElement>('tipoHistoria').value).toBe('Geriatría (VGI)');
    expect(campo<HTMLSelectElement>('plantillaId').value).toBe('tipo-vgi');
    expect(campo<HTMLSelectElement>('tipo').value).toBe('Control');
  });

  it('corrige fecha, tipo y motivo y conserva la copia de la plantilla si no se cambió', async () => {
    const { elemento, cambiar, guardar } = await abrir();
    await cambiar('fecha', '2026-12-21T16:30');
    await cambiar('tipo', 'Primera vez');
    await cambiar('motivo', ' Caídas ');
    await guardar();
    expect(consultas.cambiarDatos).toHaveBeenCalledWith('pa', 'co', {
      fecha: new Date(2026, 11, 21, 16, 30),
      tipo: 'Primera vez',
      tipoHistoria: 'Geriatría (VGI)',
      plantilla: copiaVieja,
      motivo: 'Caídas',
    });
    expect(elemento.textContent).toContain('Datos guardados.');
  });

  it('al cambiar el tipo de historia propone su plantilla y guarda una copia nueva', async () => {
    const { campo, cambiar, guardar } = await abrir();
    await cambiar('tipoHistoria', 'Emergencia');
    expect(campo<HTMLSelectElement>('plantillaId').value).toBe(PLANTILLAS_DE_TIPO.Emergencia.id);
    await guardar();
    const { id, nombre, secciones } = PLANTILLAS_DE_TIPO.Emergencia;
    expect(consultas.cambiarDatos.mock.calls[0][2]).toMatchObject({ tipoHistoria: 'Emergencia', plantilla: { id, nombre, secciones } });
  });

  it('si no se puede guardar, lo dice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Mock propio: al mock compartido, después de mockResolvedValue, Vitest le anota el error aunque el componente lo atrape
    const { elemento, guardar } = await abrir({ cambiarDatos: vi.fn(async () => Promise.reject(new Error('sin red'))) });
    await guardar();
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudieron guardar los cambios');
  });
});

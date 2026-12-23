import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { EditarPlantilla } from './editar-plantilla';
import { adaptar, PlantillasService } from './plantillas.service';
import { MENSAJE_SALIR_EDITANDO, sinCambiosPendientes } from './salir-editando';
import { DE_TIPO, PLANTILLAS_DE_TIPO } from './tipos';

describe('EditarPlantilla', () => {
  const propia = { id: 'p1', nombre: 'Control', tipoHistoria: 'Medicina interna' as const, secciones: [{ titulo: 'Motivo', instruccion: 'Por qué consulta', campos: [] }] };
  const servicio = {
    plantilla: vi.fn(),
    porTipo: () => of(Object.fromEntries(DE_TIPO.map((p) => [p.tipoHistoria, p.id]))),
    crear: vi.fn(),
    actualizar: vi.fn(),
    elegirParaTipo: vi.fn(),
  };

  async function abrir(entradas: Record<string, string> = {}) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PlantillasService, useValue: servicio }] });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(EditarPlantilla);
    for (const [nombre, valor] of Object.entries(entradas)) fixture.componentRef.setInput(nombre, valor);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const botones = () => [...elemento.querySelectorAll('button')].map((b) => b.textContent!.trim());
    const tocar = async (texto: string) => {
      [...elemento.querySelectorAll('button')].find((b) => b.textContent!.trim() === texto)!.click();
      await fixture.whenStable();
    };
    const escribir = async (campo: HTMLInputElement | HTMLTextAreaElement, valor: string) => {
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    return { fixture, elemento, botones, tocar, escribir, navegar };
  }

  beforeEach(() => {
    servicio.plantilla.mockReset().mockImplementation((id: string) => of(DE_TIPO.find((p) => p.id === id) ?? propia));
    servicio.crear.mockReset().mockResolvedValue('nueva');
    servicio.actualizar.mockReset().mockResolvedValue(undefined);
    servicio.elegirParaTipo.mockReset().mockResolvedValue(undefined);
  });

  it('la de un tipo de historia se ve pero no se edita, y se puede copiar', async () => {
    const { elemento, botones } = await abrir({ plantillaId: 'tipo-vgi' });
    expect(elemento.querySelectorAll('fieldset.seccion')).toHaveLength(7);
    expect(elemento.querySelector('fieldset')!.disabled).toBe(true);
    expect(botones()).toEqual([]);
    expect(elemento.querySelector('a.boton')!.getAttribute('href')).toBe('/plantillas/nueva?desde=tipo-vgi');
    expect(elemento.textContent).toContain('Se propone al abrir consultas de Geriatría (VGI).');
  });

  it('una nueva empieza como copia de la de Medicina interna; se agregan secciones y campos de escala', async () => {
    const { fixture, elemento, tocar, escribir, navegar } = await abrir();
    expect(elemento.querySelectorAll('fieldset.seccion')).toHaveLength(6);
    await escribir(elemento.querySelector('input')!, ' Control geriátrico ');
    await tocar('Agregar sección');
    const ultima = () => [...elemento.querySelectorAll('fieldset.seccion')].at(-1)!;
    await escribir(ultima().querySelector('input')!, ' Funcional ');
    [...ultima().querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Agregar campo')!.click();
    await fixture.whenStable();
    await escribir(ultima().querySelector('.campo input')!, 'ABVD');
    const tipo = ultima().querySelector<HTMLSelectElement>('.campo select')!;
    tipo.value = 'escala';
    tipo.dispatchEvent(new Event('change'));
    await tocar('Guardar');

    const guardada = servicio.crear.mock.calls[0][0];
    expect(guardada.nombre).toBe('Control geriátrico');
    expect(guardada.tipoHistoria).toBe('Medicina interna');
    expect(guardada.secciones.at(-1)).toEqual({ titulo: 'Funcional', instruccion: '', campos: [{ nombre: 'ABVD', tipo: 'escala', escala: 'lawton' }] });
    expect(navegar).toHaveBeenCalledWith('/plantillas');
  });

  it('avisa antes de salir solo si hay cambios sin guardar', async () => {
    const { fixture, elemento, tocar, escribir } = await abrir({ plantillaId: 'p1' });
    const salir = () => sinCambiosPendientes(fixture.componentInstance, {} as never, {} as never, {} as never);
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(salir()).toBe(true);
    await escribir(elemento.querySelector('input')!, 'Control anual');
    expect(salir()).toBe(false);
    expect(confirmar).toHaveBeenCalledWith(MENSAJE_SALIR_EDITANDO);
    await tocar('Guardar');
    expect(salir()).toBe(true);
  });

  it('una propia de un tipo se puede proponer para ese tipo', async () => {
    const { botones, tocar } = await abrir({ plantillaId: 'p1' });
    expect(botones()).toContain('Proponer para Medicina interna');
    await tocar('Proponer para Medicina interna');
    expect(servicio.elegirParaTipo).toHaveBeenCalledWith('Medicina interna', 'p1');
  });

  it('una plantilla de texto vieja se abre como plantilla de una sección', () => {
    expect(adaptar({ id: 'v1', ownerId: 'm', nombre: 'Vieja', contenido: 'Peso:\nTalla:', creado: null as never })).toEqual({
      id: 'v1',
      nombre: 'Vieja',
      tipoHistoria: null,
      secciones: [{ titulo: 'Informe', instruccion: 'Peso:\nTalla:', campos: [] }],
    });
    expect(PLANTILLAS_DE_TIPO.Emergencia.secciones.map((s) => s.titulo)).toEqual(['Antecedentes', 'Motivo de consulta', 'Medicación habitual', 'Enfermedad actual', 'Examen', 'Plan']);
  });
});

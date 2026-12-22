import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { ErrorIa, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { Barra } from '../shared/barra';
import { PlantillaCopia } from '../shared/modelo';
import { seudonimosDe } from '../shared/seudonimos';
import { CerrarConsulta } from './cerrar-consulta';
import { ConsultasService } from './consultas.service';

describe('CerrarConsulta', () => {
  const fecha = Timestamp.fromDate(new Date(2026, 11, 18, 10, 30));
  const plantilla: PlantillaCopia = {
    id: 'p1',
    nombre: 'Control pediátrico',
    secciones: [
      { titulo: 'Crecimiento', instruccion: 'Peso y talla', campos: [{ nombre: 'Peso', tipo: 'texto' }, { nombre: 'Talla', tipo: 'texto' }] },
      { titulo: 'Plan', instruccion: 'Indicaciones', campos: [] },
    ],
  };
  const consulta = { fecha, tipo: 'Control', tipoHistoria: 'Medicina interna', plantilla, motivo: 'Dolor lumbar', estado: 'abierta' };
  const mensajes = [{ autor: 'medica', origen: 'voz', texto: 'Dolor desde hace tres días', posterior: false, creado: fecha }];
  const consultas = { consulta: vi.fn(), mensajes: () => of(mensajes), cerrar: vi.fn() };
  const ia = { extraer: vi.fn() };

  async function abrir(generar?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: consultas },
        { provide: IaService, useValue: ia },
        { provide: PacientesService, useValue: { seudonimos: () => of(seudonimosDe({ nombre: 'Ana Pérez', documento: '1.234.567-8', telefono: null, email: null, direccion: null })) } },
      ],
    });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(CerrarConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    if (generar) fixture.componentRef.setInput('generar', generar);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const boton = (texto: string) => [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
    const tocar = async (texto: string) => {
      boton(texto).click();
      await fixture.whenStable();
    };
    const textos = () => [...elemento.querySelectorAll('textarea')].map((t) => t.value);
    return { fixture, elemento, boton, tocar, navegar, textos };
  }

  beforeEach(() => {
    consultas.consulta.mockReset().mockReturnValue(of(consulta));
    consultas.cerrar.mockReset().mockResolvedValue(undefined);
    ia.extraer.mockReset().mockResolvedValue({ s0: { c0: '20 kg' }, s1: { c0: 'Control en un mes' } });
  });

  it('usa la plantilla copiada al abrir la consulta y no guarda nada hasta confirmar', async () => {
    const { elemento, tocar, textos } = await abrir();
    expect(elemento.textContent).toContain('Plantilla: Control pediátrico');
    expect(elemento.querySelector('textarea')).toBeNull();

    await tocar('Generar informe');
    const [pedido, esquema, seudonimos] = ia.extraer.mock.calls[0];
    expect(pedido).toContain('s0: Crecimiento. Buscá: Peso y talla.');
    expect(pedido).toContain('Dolor desde hace tres días');
    expect(Object.keys(esquema.properties)).toEqual(['s0', 's1', 'otros', 'medicacion', 'paraclinica']);
    // La IA recibe los seudónimos del paciente: el servicio de IA los aplica antes de mandar el pedido
    expect(seudonimos.ocultar('Ana Pérez')).toBe('[PACIENTE]');
    expect(textos()).toEqual(['20 kg', '', 'Control en un mes']);
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('guarda el informe por secciones, corregido por la médica, y vuelve a la consulta', async () => {
    const { fixture, elemento, tocar, navegar } = await abrir();
    await tocar('Generar informe');
    const talla = elemento.querySelectorAll('textarea')[1];
    talla.value = ' 110 cm ';
    talla.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    await tocar('Confirmar y cerrar');
    expect(consultas.cerrar).toHaveBeenCalledWith('pa', 'co', {
      secciones: [
        { titulo: 'Crecimiento', campos: [{ nombre: 'Peso', tipo: 'texto', valor: '20 kg' }, { nombre: 'Talla', tipo: 'texto', valor: '110 cm' }] },
        { titulo: 'Plan', campos: [{ nombre: 'Plan', tipo: 'texto', valor: 'Control en un mes' }] },
      ],
      plantillaId: 'p1',
      plantillaNombre: 'Control pediátrico',
    }, { medicacion: [], paraclinica: [] });
    expect(navegar).toHaveBeenCalledWith(['/pacientes', 'pa', 'consultas', 'co']);
  });

  it('la medicación y la paraclínica propuestas se corrigen o descartan, y solo se guardan al confirmar', async () => {
    ia.extraer.mockResolvedValue({
      s0: { c0: '20 kg' },
      s1: { c0: 'Cambio loratadina por fexofenadina desde hoy' },
      medicacion: [
        { tipo: 'cambio', farmaco: 'Fexofenadina', dosis: '180 mg/día', farmacoAnterior: 'Loratadina', dosisAnterior: null, fecha: null, motivo: 'Somnolencia' },
        { tipo: 'inicio', farmaco: 'Paracetamol', dosis: null, farmacoAnterior: null, dosisAnterior: null, fecha: null, motivo: null },
      ],
      paraclinica: [
        { estudio: 'HbA1c', valor: '7,2', unidad: '%', fecha: '2026-12-01' },
        { estudio: 'Plaquetas', valor: '25000', unidad: '/mm3', fecha: '2026-12-01' },
      ],
    });
    const { fixture, elemento, tocar } = await abrir();
    await tocar('Generar informe');
    const descartar = [...elemento.querySelectorAll('button')].filter((b) => b.textContent!.includes('Descartar'));
    expect(descartar).toHaveLength(4);
    descartar[1].click();
    await fixture.whenStable();
    expect(elemento.textContent).not.toContain('Paracetamol');
    expect(consultas.cerrar).not.toHaveBeenCalled();

    // Lo que escribe la médica queda tal cual en el campo; pasa a número recién al confirmar
    const plaquetas = [...elemento.querySelectorAll<HTMLInputElement>('app-revisar-eventos input')].find((i) => i.value === '25000')!;
    plaquetas.value = '250.000';
    plaquetas.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(plaquetas.value).toBe('250.000');

    await tocar('Confirmar y cerrar');
    expect(consultas.cerrar.mock.calls[0][3]).toEqual({
      medicacion: [{ tipo: 'cambio', farmaco: 'Fexofenadina', dosis: '180 mg/día', farmacoAnterior: 'Loratadina', dosisAnterior: null, fecha: '2026-12-18', motivo: 'Somnolencia' }],
      paraclinica: [
        { estudio: 'HbA1c', valor: 7.2, unidad: '%', fecha: '2026-12-01' },
        { estudio: 'Plaquetas', valor: 250000, unidad: '/mm3', fecha: '2026-12-01' },
      ],
    });
  });

  it('una escala se revisa ítem por ítem y el puntaje lo calcula la app', async () => {
    const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
    consultas.consulta.mockReturnValue(of({ ...consulta, plantilla: vgi }));
    ia.extraer.mockResolvedValue({ s3: { c2: [10, 5, 10, 5, 10, 10, 10, 15, 15, 10], puntaje: 40 } });
    const { fixture, elemento, tocar } = await abrir();
    await tocar('Generar informe');
    expect(elemento.querySelectorAll('app-revisar-informe fieldset')).toHaveLength(7);
    const barthel = [...elemento.querySelectorAll('summary')].find((s) => s.textContent!.includes('ABVD'))!;
    expect(barthel.textContent).toContain('Barthel: 100 de 100, independiente');

    const escalones = barthel.parentElement!.querySelectorAll('select')[9];
    escalones.value = '0';
    escalones.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(barthel.textContent).toContain('Barthel: 90 de 100, dependencia leve');
  });

  it('desde el cierre por voz genera el informe sin tocar nada', async () => {
    const { textos } = await abrir('1');
    expect(ia.extraer).toHaveBeenCalledOnce();
    expect(textos()[0]).toBe('20 kg');
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('si la IA falla muestra el mensaje, no cierra y deja completarlo a mano', async () => {
    ia.extraer.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { elemento, tocar, textos } = await abrir();
    await tocar('Generar informe');
    expect(elemento.querySelector('[role=alert]')!.textContent).toContain(MENSAJE_AGOTADO);
    expect(elemento.querySelector('textarea')).toBeNull();
    await tocar('Completar sin la IA');
    expect(textos()).toEqual(['', '', '']);
    const confirmar = [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes('Confirmar y cerrar'))!;
    expect(confirmar.disabled).toBe(true);
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('avisa qué secciones quedaron sin datos, pero deja cerrar igual', async () => {
    ia.extraer.mockResolvedValue({ s0: { c0: '20 kg' } });
    const { elemento, boton } = await abrir();
    boton('Generar informe').click();
    await vi.waitFor(() => expect(elemento.querySelector('.aviso')).not.toBeNull());
    expect(elemento.querySelector('.aviso')!.textContent).toContain('Quedaron secciones sin datos: Plan. Podés cerrar igual.');
    expect(boton('Confirmar y cerrar').disabled).toBe(false);
  });

  it('una consulta de la v1, sin plantilla, se cierra con la de Medicina interna', async () => {
    consultas.consulta.mockReturnValue(of({ fecha, tipo: 'Control', motivo: 'Dolor lumbar', estado: 'abierta' }));
    const { elemento } = await abrir();
    expect(elemento.textContent).toContain('Plantilla: Medicina interna (provisoria)');
  });

  it('una consulta ya cerrada no se vuelve a cerrar', async () => {
    consultas.consulta.mockReturnValue(of({ ...consulta, estado: 'cerrada' }));
    const { elemento } = await abrir('1');
    expect(elemento.textContent).toContain('Esta consulta ya está cerrada.');
    expect(ia.extraer).not.toHaveBeenCalled();
  });
});

describe('CerrarConsulta, navegación', () => {
  it('oculta la barra de navegación mientras se muestra y deja "Volver a la consulta"', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: { consulta: () => of({ estado: 'cerrada' }) } },
        { provide: IaService, useValue: {} },
        { provide: PacientesService, useValue: { seudonimos: () => of(undefined) } },
      ],
    });
    const fixture = TestBed.createComponent(CerrarConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    await fixture.whenStable();
    const barra = TestBed.inject(Barra);
    expect(barra.oculta()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('app-volver a')?.getAttribute('href')).toBe('/pacientes/pa/consultas/co');
    fixture.destroy();
    expect(barra.oculta()).toBe(false);
  });
});

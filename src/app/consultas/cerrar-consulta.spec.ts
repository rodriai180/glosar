import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ClaveService } from '../cifrado/clave.service';
import { ErrorIa, IaService, MENSAJE_AGOTADO } from '../ia/ia.service';
import { HistoriaService } from '../pacientes/historia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { RegistroService } from '../registro/registro.service';
import { Barra } from '../shared/barra';
import { PlantillaCopia } from '../shared/modelo';
import { seudonimosDe } from '../shared/seudonimos';
import { CerrarConsulta, CONSULTA_CAMBIO, PLANTILLA_CAMBIO, SIN_NOTAS } from './cerrar-consulta';
import { ConsultasService } from './consultas.service';

// Lo que necesita el PDF de la consulta cerrada (el PDF se prueba en importar-exportar/) y la clave abierta, que
// mantiene vivos los borradores
const proveedoresDelPdf = [
  { provide: ClaveService, useValue: { clave: signal({}) } },
  { provide: HistoriaService, useValue: { datos: () => new Promise(() => undefined) } },
  { provide: RegistroService, useValue: { registrar: vi.fn() } },
];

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
  const consultas = { consulta: vi.fn(), mensajes: vi.fn(), cerrar: vi.fn() };
  const ia = { extraer: vi.fn() };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: consultas },
        { provide: IaService, useValue: ia },
        { provide: PacientesService, useValue: { seudonimos: () => of(seudonimosDe({ nombre: 'Ana Pérez', documento: '1.234.567-8', telefono: null, email: null, direccion: null })) } },
        ...proveedoresDelPdf,
      ],
    });
    return entrar();
  }

  // Otra entrada a la misma pantalla, con los mismos servicios (los borradores viven en un servicio raíz)
  async function entrar() {
    const fixture = TestBed.createComponent(CerrarConsulta);
    fixture.componentRef.setInput('pacienteId', 'pa');
    fixture.componentRef.setInput('consultaId', 'co');
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const boton = (texto: string) => [...elemento.querySelectorAll('button')].find((b) => b.textContent!.includes(texto))!;
    const tocar = async (texto: string) => {
      boton(texto).click();
      await fixture.whenStable();
    };
    const textos = () => [...elemento.querySelectorAll('textarea')].map((t) => t.value);
    const secciones = () => [...elemento.querySelectorAll<HTMLButtonElement>('button.seccion')];
    // El informe llega de la IA sin que la médica toque nada
    const generado = () => vi.waitFor(() => expect(secciones().length).toBeGreaterThan(0));
    return { fixture, elemento, boton, tocar, textos, secciones, generado };
  }

  beforeEach(() => {
    consultas.consulta.mockReset().mockReturnValue(of(consulta));
    consultas.mensajes.mockReset().mockReturnValue(of(mensajes));
    consultas.cerrar.mockReset().mockResolvedValue(undefined);
    ia.extraer.mockReset().mockResolvedValue({ s0: { c0: '20 kg' }, s1: { c0: 'Control en un mes' } });
  });

  it('al entrar genera el informe solo, una vez, con la plantilla copiada, y lo muestra como borrador sin guardar nada (R9)', async () => {
    const { fixture, elemento, textos, secciones, generado } = await abrir();
    await generado();
    expect(elemento.textContent).toContain('Plantilla: Control pediátrico');
    expect(ia.extraer).toHaveBeenCalledOnce();
    const [pedido, esquema, seudonimos] = ia.extraer.mock.calls[0];
    expect(pedido).toContain('s0: Crecimiento. Buscá: Peso y talla.');
    expect(pedido).toContain('Dolor desde hace tres días');
    expect(Object.keys(esquema.properties)).toEqual(['s0', 's1', 'otros', 'medicacion', 'paraclinica']);
    // La IA recibe los seudónimos del paciente: el servicio de IA los aplica antes de mandar el pedido
    expect(seudonimos.ocultar('Ana Pérez')).toBe('[PACIENTE]');

    // Para leer, no para llenar: cada sección como queda en el informe
    expect(textos()).toEqual([]);
    expect(secciones().map((s) => s.textContent)).toEqual([
      expect.stringContaining('CrecimientoPeso: 20 kgTocá para corregir'),
      expect.stringContaining('PlanControl en un mesTocá para corregir'),
    ]);
    expect(elemento.querySelector('.borrador')!.textContent).toContain('Borrador: no se guarda hasta que confirmes.');
    expect(consultas.cerrar).not.toHaveBeenCalled();

    fixture.detectChanges();
    await fixture.whenStable();
    expect(ia.extraer).toHaveBeenCalledOnce();
  });

  it('se toca una sección para corregirla, se confirma y queda el informe con el PDF y Volver al paciente', async () => {
    const enVivo = new BehaviorSubject<object>(consulta);
    consultas.consulta.mockReturnValue(enVivo);
    const { fixture, elemento, tocar, textos, secciones, generado } = await abrir();
    await generado();
    secciones()[0].click();
    await fixture.whenStable();
    expect(textos()).toEqual(['20 kg', '']);
    const talla = elemento.querySelectorAll('textarea')[1];
    talla.value = ' 110 cm ';
    talla.dispatchEvent(new Event('input'));
    await tocar('Listo');
    expect(secciones()[0].textContent).toContain('Talla: 110 cm');

    await tocar('Confirmar y cerrar');
    const informe = {
      secciones: [
        { titulo: 'Crecimiento', campos: [{ nombre: 'Peso', tipo: 'texto', valor: '20 kg' }, { nombre: 'Talla', tipo: 'texto', valor: '110 cm' }] },
        { titulo: 'Plan', campos: [{ nombre: 'Plan', tipo: 'texto', valor: 'Control en un mes' }] },
      ],
      plantillaId: 'p1',
      plantillaNombre: 'Control pediátrico',
    };
    expect(consultas.cerrar).toHaveBeenCalledWith('pa', 'co', informe, { medicacion: [], paraclinica: [] });

    // El listener trae la consulta cerrada
    enVivo.next({ ...consulta, estado: 'cerrada', informe });
    await fixture.whenStable();
    expect(elemento.querySelector('h1')!.textContent).toBe('Consulta cerrada');
    expect(elemento.querySelector('app-vista-informe')!.textContent).toContain('110 cm');
    expect(elemento.querySelector('app-exportar-pdf')).not.toBeNull();
    const volver = [...elemento.querySelectorAll('a')].find((a) => a.textContent!.includes('Volver al paciente'))!;
    expect(volver.getAttribute('href')).toBe('/pacientes/pa');
  });

  it('volver y entrar otra vez recupera el borrador corregido sin llamar de nuevo a la IA', async () => {
    const primera = await abrir();
    await primera.generado();
    primera.secciones()[1].click();
    await primera.fixture.whenStable();
    const plan = primera.elemento.querySelector('textarea')!;
    plan.value = 'Control en dos semanas';
    plan.dispatchEvent(new Event('input'));
    await primera.fixture.whenStable();
    primera.fixture.destroy();

    const segunda = await entrar();
    await segunda.generado();
    expect(segunda.secciones()[1].textContent).toContain('Control en dos semanas');
    expect(ia.extraer).toHaveBeenCalledOnce();
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('si se agregó una nota después de armar el borrador, lo avisa hasta generar de nuevo', async () => {
    const primera = await abrir();
    await primera.generado();
    expect(primera.elemento.textContent).not.toContain(CONSULTA_CAMBIO);
    primera.fixture.destroy();

    consultas.mensajes.mockReturnValue(of([...mensajes, { ...mensajes[0], texto: 'Alergia a la penicilina' }]));
    const segunda = await entrar();
    await segunda.generado();
    expect(segunda.elemento.textContent).toContain(CONSULTA_CAMBIO);
    expect(segunda.boton('Confirmar y cerrar').disabled).toBe(false);
    expect(ia.extraer).toHaveBeenCalledOnce();

    segunda.secciones()[0].click();
    await segunda.fixture.whenStable();
    expect(segunda.textos()).not.toEqual([]);
    await segunda.tocar('Generar de nuevo');
    await vi.waitFor(() => expect(segunda.elemento.textContent).not.toContain(CONSULTA_CAMBIO));
    // La corrección que estaba abierta era del borrador anterior
    expect(segunda.textos()).toEqual([]);
    expect(ia.extraer.mock.calls[1][0]).toContain('Alergia a la penicilina');
  });

  it('si cambió la fecha después de armar el borrador, también lo avisa', async () => {
    const enVivo = new BehaviorSubject<object>(consulta);
    consultas.consulta.mockReturnValue(enVivo);
    const { fixture, elemento, tocar, generado } = await abrir();
    await generado();
    enVivo.next({ ...consulta, fecha: Timestamp.fromDate(new Date(2026, 11, 17, 10, 30)) });
    await fixture.whenStable();
    expect(elemento.textContent).toContain(CONSULTA_CAMBIO);
    await tocar('Ya lo revisé');
    expect(elemento.textContent).not.toContain(CONSULTA_CAMBIO);
    expect(ia.extraer).toHaveBeenCalledOnce();
  });

  it('si cambió la plantilla, no deja cerrar con las secciones de la anterior hasta armarlo de nuevo', async () => {
    const primera = await abrir();
    await primera.generado();
    primera.fixture.destroy();

    const otra = { id: 'p2', nombre: 'Seguimiento', secciones: [{ titulo: 'Evolución', instruccion: 'Cómo sigue', campos: [] }] };
    consultas.consulta.mockReturnValue(of({ ...consulta, plantilla: otra }));
    const segunda = await entrar();
    await segunda.generado();
    expect(segunda.elemento.textContent).toContain(PLANTILLA_CAMBIO);
    expect(segunda.boton('Confirmar y cerrar').disabled).toBe(true);
    expect(segunda.boton('Completar sin la IA')).toBeDefined();

    ia.extraer.mockResolvedValue({ s0: { c0: 'Mejoró' } });
    await segunda.tocar('Generar de nuevo');
    await vi.waitFor(() => expect(segunda.boton('Confirmar y cerrar').disabled).toBe(false));
    expect(segunda.elemento.textContent).not.toContain(PLANTILLA_CAMBIO);
    await segunda.tocar('Confirmar y cerrar');
    expect(consultas.cerrar.mock.calls[0][2]).toEqual({
      secciones: [{ titulo: 'Evolución', campos: [{ nombre: 'Evolución', tipo: 'texto', valor: 'Mejoró' }] }],
      plantillaId: 'p2',
      plantillaNombre: 'Seguimiento',
    });
  });

  it('si sale mientras se genera, el informe la espera al volver sin otra llamada a la IA', async () => {
    let responder!: (respuesta: object) => void;
    ia.extraer.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const primera = await abrir();
    primera.fixture.destroy();
    responder({ s0: { c0: '20 kg' } });
    await new Promise((resolve) => setTimeout(resolve));

    const segunda = await entrar();
    await segunda.generado();
    expect(segunda.elemento.textContent).toContain('Peso: 20 kg');
    expect(ia.extraer).toHaveBeenCalledOnce();
  });

  it('si sale mientras genera de nuevo, al volver está el informe nuevo', async () => {
    const primera = await abrir();
    await primera.generado();
    let responder!: (respuesta: object) => void;
    ia.extraer.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    await primera.tocar('Generar de nuevo');
    primera.fixture.destroy();
    responder({ s0: { c0: '21 kg' } });
    await new Promise((resolve) => setTimeout(resolve));

    const segunda = await entrar();
    await segunda.generado();
    expect(segunda.elemento.textContent).toContain('Peso: 21 kg');
    expect(ia.extraer).toHaveBeenCalledTimes(2);
  });

  it('si vuelve antes de que llegue el informe nuevo, lo ve al llegar, salvo que ya haya corregido el anterior', async () => {
    for (const corrige of [false, true]) {
      TestBed.resetTestingModule();
      ia.extraer.mockReset().mockResolvedValue({ s0: { c0: '20 kg' } });
      const primera = await abrir();
      await primera.generado();
      let responder!: (respuesta: object) => void;
      ia.extraer.mockReturnValue(new Promise((resolve) => (responder = resolve)));
      await primera.tocar('Generar de nuevo');
      primera.fixture.destroy();
      const segunda = await entrar();
      await segunda.generado();
      if (corrige) {
        segunda.secciones()[0].click();
        await segunda.fixture.whenStable();
        const peso = segunda.elemento.querySelector('textarea')!;
        peso.value = '22 kg';
        peso.dispatchEvent(new Event('input'));
        await segunda.tocar('Listo');
      }
      responder({ s0: { c0: '21 kg' } });
      await new Promise((resolve) => setTimeout(resolve));
      await segunda.fixture.whenStable();
      expect(segunda.elemento.textContent).toContain(corrige ? 'Peso: 22 kg' : 'Peso: 21 kg');
    }
  });

  it('si no carga la consulta o las notas, lo dice y Reintentar la recupera', async () => {
    for (const dato of [consultas.consulta, consultas.mensajes]) {
      TestBed.resetTestingModule();
      dato.mockReturnValueOnce(throwError(() => new Error('sin permiso')));
      const { elemento, tocar, generado } = await abrir();
      expect(elemento.querySelector('[role=alert]')!.textContent).toContain('No se pudo cargar la consulta.');
      await tocar('Reintentar');
      await generado();
      expect(elemento.querySelector('[role=alert]')).toBeNull();
    }
  });

  it('si entra sin notas y después llega una, genera el informe', async () => {
    const notas = new BehaviorSubject<object[]>([]);
    consultas.mensajes.mockReturnValue(notas);
    const { elemento, generado } = await abrir();
    expect(elemento.textContent).toContain(SIN_NOTAS);
    notas.next(mensajes);
    await generado();
    expect(ia.extraer).toHaveBeenCalledOnce();
  });

  it('"Generar de nuevo" es secundario, avisa que reemplaza lo corregido y vuelve a pedir el informe', async () => {
    const { elemento, boton, tocar, generado } = await abrir();
    await generado();
    expect(boton('Generar de nuevo').className).toBe('boton-secundario');
    expect(elemento.textContent).toContain('Generar de nuevo reemplaza lo que hayas corregido.');
    ia.extraer.mockResolvedValue({ s0: { c0: '21 kg' } });
    await tocar('Generar de nuevo');
    await vi.waitFor(() => expect(elemento.textContent).toContain('Peso: 21 kg'));
    expect(ia.extraer).toHaveBeenCalledTimes(2);
  });

  it('mientras genera muestra que está trabajando y "Confirmar y cerrar" dice por qué espera', async () => {
    let responder!: (respuesta: object) => void;
    ia.extraer.mockReturnValue(new Promise((resolve) => (responder = resolve)));
    const { fixture, elemento, boton, tocar, generado } = await abrir();
    fixture.detectChanges();
    expect(elemento.querySelector('.trabajando')!.textContent).toContain('Armando el informe con tus notas...');
    responder({ s0: { c0: '20 kg' } });
    await generado();
    expect(elemento.querySelector('.trabajando')).toBeNull();

    ia.extraer.mockReturnValue(new Promise(() => undefined));
    await tocar('Generar de nuevo');
    expect(boton('Confirmar y cerrar').disabled).toBe(true);
    expect(elemento.querySelector('.confirmar')!.textContent).toContain('Esperá a que termine el informe.');
  });

  it('sin notas no llama a la IA: lo explica y ofrece volver a la consulta', async () => {
    consultas.mensajes.mockReturnValue(of([]));
    const { elemento, tocar, boton, secciones } = await abrir();
    expect(elemento.textContent).toContain(SIN_NOTAS);
    expect(ia.extraer).not.toHaveBeenCalled();
    const volver = [...elemento.querySelectorAll('main > div a')].find((a) => a.textContent!.includes('Volver a la consulta'))!;
    expect(volver.className).toBe('boton');
    expect(volver.getAttribute('href')).toBe('/pacientes/pa/consultas/co');

    await tocar('Completar sin la IA');
    expect(secciones()).toHaveLength(2);
    expect(boton('Generar de nuevo')).toBeUndefined();
    expect(ia.extraer).not.toHaveBeenCalled();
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
    const { fixture, elemento, tocar, generado } = await abrir();
    await generado();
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

  it('con un evento incompleto, "Confirmar y cerrar" queda apagado y dice qué falta', async () => {
    ia.extraer.mockResolvedValue({ s0: { c0: '20 kg' }, paraclinica: [{ estudio: 'HbA1c', valor: '7,2', unidad: '%', fecha: '2026-12-01' }] });
    const { fixture, elemento, boton, generado } = await abrir();
    await generado();
    expect(boton('Confirmar y cerrar').disabled).toBe(false);
    const valor = [...elemento.querySelectorAll<HTMLInputElement>('app-revisar-eventos input')].find((i) => i.value === '7,2')!;
    valor.value = '';
    valor.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(boton('Confirmar y cerrar').disabled).toBe(true);
    expect(elemento.querySelector('.confirmar')!.textContent).toContain('Completá o descartá la medicación y los estudios');
  });

  it('una escala se revisa ítem por ítem y el puntaje lo calcula la app', async () => {
    const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'];
    consultas.consulta.mockReturnValue(of({ ...consulta, plantilla: vgi }));
    ia.extraer.mockResolvedValue({ s3: { c2: [10, 5, 10, 5, 10, 10, 10, 15, 15, 10], puntaje: 40 } });
    const { fixture, elemento, secciones, generado } = await abrir();
    await generado();
    for (const seccion of secciones()) seccion.click();
    await fixture.whenStable();
    expect(elemento.querySelectorAll('app-revisar-informe fieldset')).toHaveLength(7);
    const barthel = [...elemento.querySelectorAll('summary')].find((s) => s.textContent!.includes('ABVD'))!;
    expect(barthel.textContent).toContain('Barthel: 100 de 100, independiente');

    const escalones = barthel.parentElement!.querySelectorAll('select')[9];
    escalones.value = '0';
    escalones.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(barthel.textContent).toContain('Barthel: 90 de 100, dependencia leve');
  });

  it('si la IA falla muestra el mensaje, ofrece reintentar y deja completarlo a mano sin cerrar vacío', async () => {
    ia.extraer.mockRejectedValue(new ErrorIa(MENSAJE_AGOTADO));
    const { elemento, boton, tocar, secciones } = await abrir();
    await vi.waitFor(() => expect(elemento.querySelector('[role=alert]')?.textContent).toContain(MENSAJE_AGOTADO));
    expect(secciones()).toHaveLength(0);

    await tocar('Reintentar');
    await vi.waitFor(() => expect(ia.extraer).toHaveBeenCalledTimes(2));

    await vi.waitFor(() => expect(boton('Completar sin la IA')).toBeDefined());
    await tocar('Completar sin la IA');
    expect(secciones().map((s) => s.textContent)).toEqual([expect.stringContaining('Sin datos'), expect.stringContaining('Sin datos')]);
    expect(boton('Confirmar y cerrar').disabled).toBe(true);
    expect(elemento.querySelector('.confirmar')!.textContent).toContain('el informe necesita al menos una sección con datos');
    expect(consultas.cerrar).not.toHaveBeenCalled();
  });

  it('avisa qué secciones quedaron sin datos, pero deja cerrar igual', async () => {
    ia.extraer.mockResolvedValue({ s0: { c0: '20 kg' } });
    const { elemento, boton } = await abrir();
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
    const { elemento, boton } = await abrir();
    expect(elemento.querySelector('h1')!.textContent).toBe('Consulta cerrada');
    expect(boton('Confirmar y cerrar')).toBeUndefined();
    expect(ia.extraer).not.toHaveBeenCalled();
  });
});

describe('CerrarConsulta, navegación', () => {
  it('oculta la barra de navegación mientras se muestra y deja "Volver a la consulta"', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ConsultasService, useValue: { consulta: () => of({ estado: 'cerrada' }), mensajes: () => of([]) } },
        { provide: IaService, useValue: {} },
        { provide: PacientesService, useValue: { seudonimos: () => of(undefined) } },
        ...proveedoresDelPdf,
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

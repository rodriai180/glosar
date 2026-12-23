import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { datosDeBusqueda, ListaPacientes } from './lista-pacientes';
import { PacientesService } from './pacientes.service';

type Datos = { id: string; nombre: string; documento: string }[];

describe('ListaPacientes', () => {
  async function crear(pacientes: () => Observable<Datos>, esperar = true) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PacientesService, useValue: { pacientes } }],
    });
    const fixture = TestBed.createComponent(ListaPacientes);
    // Con una carga que no termina, whenStable no vuelve nunca
    if (esperar) await fixture.whenStable();
    else fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const texto = () => elemento.textContent!.replace(/\s+/g, ' ');
    const campo = () => elemento.querySelector<HTMLInputElement>('input[type=search]')!;
    const nombres = () => [...elemento.querySelectorAll('li strong')].map((s) => s.textContent!.trim());
    const tocar = async (nombre: string) => {
      [...elemento.querySelectorAll<HTMLElement>('button, a')].find((b) => b.textContent!.trim() === nombre || b.getAttribute('aria-label') === nombre)!.click();
      await fixture.whenStable();
    };
    const buscar = async (valor: string) => {
      campo().value = valor;
      campo().dispatchEvent(new Event('input'));
      await fixture.whenStable();
      return nombres();
    };
    return { fixture, elemento, texto, campo, nombres, tocar, buscar };
  }

  const datos = [
    { id: '1', nombre: 'José Martínez', documento: '3.210.987-6' },
    { id: '2', nombre: 'María López', documento: '1.234.567-8' },
  ];

  afterEach(() => window.dispatchEvent(new Event('online')));

  it('filtra mientras se escribe, por nombre o documento', async () => {
    const { buscar } = await crear(() => of(datos));
    expect(await buscar('jose')).toEqual(['José Martínez']);
    expect(await buscar('maria lopez')).toEqual(['María López']);
    expect(await buscar('12345678')).toEqual(['María López']);
    expect(await buscar('')).toHaveLength(2);
  });

  it('el buscador no abre el teclado solo y tiene un botón para borrar lo escrito', async () => {
    const { elemento, campo, buscar, tocar, nombres } = await crear(() => of(datos));
    expect(document.activeElement).not.toBe(campo());
    expect(campo().autofocus).toBe(false);
    expect(elemento.querySelector('[aria-label="Borrar búsqueda"]')).toBeNull();
    await buscar('jose');
    await tocar('Borrar búsqueda');
    expect(campo().value).toBe('');
    expect(nombres()).toHaveLength(2);
  });

  it('toda la tarjeta es el enlace al paciente, con el nombre arriba y el documento abajo', async () => {
    const { elemento } = await crear(() => of(datos));
    const tarjeta = elemento.querySelector('li a')!;
    expect(tarjeta.getAttribute('href')).toBe('/pacientes/1');
    expect([...tarjeta.children].map((e) => e.textContent!.trim())).toEqual(['José Martínez', '3.210.987-6']);
  });

  it('sin resultados ofrece crear el paciente con lo que se escribió', async () => {
    const { elemento, texto, buscar } = await crear(() => of(datos));
    expect(await buscar('  Ana Gómez ')).toEqual([]);
    expect(texto()).toContain('No hay pacientes con esa búsqueda.');
    // La acción es crear ese: "Nuevo paciente", vacío, no compite
    expect(texto()).not.toContain('Nuevo paciente');
    const crearlo = [...elemento.querySelectorAll('a')].find((a) => a.textContent!.includes('Crear'))!;
    expect(crearlo.textContent!.trim()).toBe('Crear «Ana Gómez»');
    // Nombre y documento no van en la URL: quedaría en el historial del navegador sin cifrar
    expect(crearlo.getAttribute('href')).toBe('/pacientes/nuevo');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    crearlo.click();
    expect(navegar.mock.calls[0][1]).toMatchObject({ state: { nombre: 'Ana Gómez' } });
  });

  it('lo que se escribe es documento si son solo números y separadores', () => {
    expect(datosDeBusqueda('1.234.567-8')).toEqual({ documento: '1.234.567-8' });
    expect(datosDeBusqueda('María 2')).toEqual({ nombre: 'María 2' });
  });

  it('sin pacientes: un mensaje corto con Nuevo paciente e Importar paciente, sin buscador', async () => {
    const { elemento, texto, campo } = await crear(() => of([]));
    expect(texto()).toContain('Todavía no hay pacientes.');
    expect(campo()).toBeNull();
    const enlaces = [...elemento.querySelectorAll('a')].map((a) => [a.textContent!.trim(), a.getAttribute('href')]);
    expect(enlaces).toEqual([
      ['Nuevo paciente', '/pacientes/nuevo'],
      ['Importar paciente', '/importar'],
    ]);
  });

  it('mientras carga lo dice', async () => {
    const { texto } = await crear(() => NEVER, false);
    expect(texto()).toContain('Cargando pacientes...');
  });

  it('si falla la carga, "Reintentar" la vuelve a pedir', async () => {
    let intentos = 0;
    const { texto, tocar, nombres } = await crear(() => (++intentos === 1 ? throwError(() => new Error('red')) : of(datos)));
    expect(texto()).toContain('No se pudieron cargar los pacientes.');
    await tocar('Reintentar');
    expect(nombres()).toEqual(['José Martínez', 'María López']);
  });

  it('sin conexión y sin datos no dice que no hay pacientes; con datos los sigue mostrando', async () => {
    const { fixture, texto } = await crear(() => of([]));
    window.dispatchEvent(new Event('offline'));
    await fixture.whenStable();
    expect(texto()).toContain('Sin conexión. Los pacientes aparecen cuando vuelva la señal.');
    expect(texto()).not.toContain('Todavía no hay pacientes.');

    TestBed.resetTestingModule();
    const conDatos = await crear(() => of(datos));
    window.dispatchEvent(new Event('offline'));
    await conDatos.fixture.whenStable();
    expect(conDatos.nombres()).toHaveLength(2);
  });
});

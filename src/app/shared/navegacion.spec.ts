import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { SesionService } from '../auth/sesion.service';
import { ClaveService } from '../cifrado/clave.service';
import { UsoIaService } from '../ia/uso-ia.service';
import { Barra } from './barra';
import { destinoDe, Navegacion } from './navegacion';

@Component({ template: '' })
class Vacia {}

describe('Navegacion', () => {
  const cerrarSesion = vi.fn();

  // jsdom no implementa <dialog> modal; en el navegador, showModal además lleva el foco al menú y Escape lo cierra
  const { showModal, close } = HTMLDialogElement.prototype;
  afterAll(() => Object.assign(HTMLDialogElement.prototype, { showModal, close }));
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  async function mostrar({ usuario = {}, habilitado = true, clave = {}, oculta = false }: { usuario?: object | null; habilitado?: boolean; clave?: object | null; oculta?: boolean } = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(['', 'agenda', 'asistente', 'plantillas', 'importar', 'pacientes/:id'].map((path) => ({ path, component: Vacia }))),
        { provide: SesionService, useValue: { usuario: signal(usuario), habilitado: signal(habilitado), cerrarSesion } },
        { provide: ClaveService, useValue: { clave: signal(clave) } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(23) } },
        { provide: Barra, useValue: { oculta: signal(oculta) } },
      ],
    });
    const fixture = TestBed.createComponent(Navegacion);
    const router = TestBed.inject(Router);
    const ir = async (url: string) => {
      await router.navigateByUrl(url);
      await fixture.whenStable();
    };
    await ir('/');
    const elemento = fixture.nativeElement as HTMLElement;
    const menu = () => elemento.querySelector('dialog')!;
    const botonMenu = () => elemento.querySelector<HTMLButtonElement>('.barra .boton-menu')!;
    const abrir = async () => {
      botonMenu().click();
      await fixture.whenStable();
    };
    return { fixture, elemento, ir, menu, botonMenu, abrir };
  }

  beforeEach(() => cerrarSesion.mockReset());

  it('cada ruta pertenece a un destino; lo que no es principal, al Menú', () => {
    expect(['/', '/?q=1', '/pacientes/p1/consultas/c1', '/agenda', '/asistente', '/plantillas/nueva', '/registro'].map(destinoDe)).toEqual([
      'pacientes',
      'pacientes',
      'pacientes',
      'agenda',
      'asistente',
      'menu',
      'menu',
    ]);
  });

  it('muestra Pacientes, Agenda, Asistente y Menú, con su texto, y marca el destino actual', async () => {
    const { elemento, ir } = await mostrar();
    const destinos = () => [...elemento.querySelectorAll<HTMLElement>('.barra a, .barra button')];
    expect(destinos().map((d) => d.textContent!.trim())).toEqual(['Pacientes', 'Agenda', 'Asistente', 'Menú']);
    const actual = () => destinos().filter((d) => d.classList.contains('actual')).map((d) => d.textContent!.trim());
    const pagina = () => elemento.querySelector('.barra [aria-current="page"]')?.textContent!.trim();
    expect([actual(), pagina()]).toEqual([['Pacientes'], 'Pacientes']);
    await ir('/pacientes/p1');
    expect(pagina()).toBe('Pacientes');
    await ir('/agenda');
    expect([actual(), pagina()]).toEqual([['Agenda'], 'Agenda']);
    await ir('/plantillas');
    expect([actual(), pagina()]).toEqual([['Menú'], undefined]);
  });

  it('no aparece sin sesión, sin acceso, sin la clave abierta ni donde manda la grabación', async () => {
    for (const caso of [{ usuario: null }, { habilitado: false }, { clave: null }, { oculta: true }]) {
      const { elemento } = await mostrar(caso);
      expect(elemento.querySelector('nav')).toBeNull();
      TestBed.resetTestingModule();
    }
  });

  it('el menú abre con sus filas en orden, el uso de IA y Cerrar sesión, y cierra tocando afuera', async () => {
    const { elemento, menu, botonMenu, abrir, fixture } = await mostrar();
    expect(menu().open).toBe(false);
    await abrir();
    expect(menu().open).toBe(true);
    expect(botonMenu().getAttribute('aria-expanded')).toBe('true');
    const filas = [...menu().querySelectorAll('li a')].map((a) => [a.textContent!.trim(), a.getAttribute('href')]);
    expect(filas).toEqual([
      ['Importar paciente', '/importar'],
      ['Plantillas de informe', '/plantillas'],
      ['Guías clínicas', '/guias'],
      ['Configuración', '/configuracion'],
      ['Registro de accesos', '/registro'],
    ]);
    expect(menu().textContent).toContain('IA hoy: 23 de 500');
    menu().querySelector('h2')!.click();
    expect(menu().open).toBe(true);
    menu().click();
    await fixture.whenStable();
    expect(menu().open).toBe(false);
    expect(botonMenu().getAttribute('aria-expanded')).toBe('false');
    expect(elemento.querySelector('dialog')).not.toBeNull();
  });

  it('el menú cierra con "Cerrar", al tocar una fila y al volver atrás o navegar; marca la fila actual', async () => {
    const { menu, abrir, ir } = await mostrar();
    await abrir();
    menu().querySelector<HTMLButtonElement>('button.cerrar')!.click();
    expect(menu().open).toBe(false);
    await ir('/plantillas');
    await abrir();
    expect(menu().querySelector('[aria-current="page"]')?.textContent!.trim()).toBe('Plantillas de informe');
    menu().querySelector<HTMLAnchorElement>('li a')!.click();
    expect(menu().open).toBe(false);
    await abrir();
    await ir('/agenda');
    expect(menu().open).toBe(false);
  });

  it('el Menú también está fijo al costado (escritorio), con lo mismo y sin "Cerrar"; marca la fila actual', async () => {
    const { elemento, menu, ir } = await mostrar();
    const lateral = elemento.querySelector('aside')!;
    const filas = (e: Element) => [...e.querySelectorAll('li a')].map((a) => a.getAttribute('href'));
    expect(filas(lateral)).toEqual(filas(menu()));
    expect(lateral.textContent).toContain('IA hoy: 23 de 500');
    expect([...lateral.querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual(['Cerrar sesión']);
    await ir('/plantillas');
    expect(lateral.querySelector('[aria-current="page"]')?.textContent!.trim()).toBe('Plantillas de informe');
  });

  it('Cerrar sesión está en el menú', async () => {
    const { menu, abrir } = await mostrar();
    await abrir();
    [...menu().querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Cerrar sesión')!.click();
    expect(cerrarSesion).toHaveBeenCalledOnce();
  });

  it('con un campo de texto activo (teclado abierto) la barra se esconde en el celular', async () => {
    const { elemento, fixture } = await mostrar();
    const campo = document.body.appendChild(document.createElement('textarea'));
    campo.focus();
    await fixture.whenStable();
    expect(elemento.querySelector('.barra')!.classList).toContain('escribiendo');
    campo.blur();
    await fixture.whenStable();
    expect(elemento.querySelector('.barra')!.classList).not.toContain('escribiendo');
    campo.remove();
  });

  it('si navega con un campo enfocado, la barra vuelve a mostrarse', async () => {
    const { elemento, fixture, ir } = await mostrar();
    const campo = document.body.appendChild(document.createElement('textarea'));
    campo.focus();
    await fixture.whenStable();
    expect(elemento.querySelector('.barra')!.classList).toContain('escribiendo');
    await ir('/agenda');
    expect(elemento.querySelector('.barra')!.classList).not.toContain('escribiendo');
    campo.remove();
  });
});

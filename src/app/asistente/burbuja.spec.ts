import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { SesionService } from '../auth/sesion.service';
import { ClaveService } from '../cifrado/clave.service';
import { MENSAJE_SALIR_GRABANDO } from '../consultas/salir-grabando';
import { IaService } from '../ia/ia.service';
import { Barra } from '../shared/barra';
import { Grabadora } from '../voz/grabadora';
import { AsistenteService } from './asistente.service';
import { Burbuja } from './burbuja';

@Component({ template: '' })
class Vacia {}

describe('Burbuja del asistente', () => {
  // jsdom no implementa <dialog> modal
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

  const grabadora = { iniciar: vi.fn(), detener: vi.fn() };
  beforeEach(() => {
    grabadora.iniciar.mockReset().mockResolvedValue(undefined);
    grabadora.detener.mockReset().mockResolvedValue(new Blob(['audio']));
  });
  afterEach(() => vi.restoreAllMocks());

  async function mostrar({ usuario = {}, habilitado = true, oculta = false }: { usuario?: object | null; habilitado?: boolean; oculta?: boolean } = {}) {
    const clave = signal<object | null>({});
    const barraOculta = signal(oculta);
    const mensajes = signal<object[]>([]);
    const enviar = vi.fn().mockResolvedValue(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: Vacia }]),
        { provide: SesionService, useValue: { usuario: signal(usuario), habilitado: signal(habilitado) } },
        { provide: ClaveService, useValue: { clave } },
        { provide: Barra, useValue: { oculta: barraOculta } },
        { provide: Grabadora, useValue: grabadora },
        { provide: IaService, useValue: {} },
        { provide: AsistenteService, useValue: { mensajes, enviar } },
      ],
    });
    const fixture = TestBed.createComponent(Burbuja);
    await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    const burbuja = () => elemento.querySelector<HTMLButtonElement>('.burbuja');
    const ventana = () => elemento.querySelector('dialog')!;
    const tocar = async (texto: string) => {
      [...ventana().querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith(texto))!.click();
      await fixture.whenStable();
    };
    const abrir = async () => {
      burbuja()!.click();
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(elemento.querySelector('app-asistente')).not.toBeNull();
      });
    };
    return { fixture, elemento, burbuja, ventana, tocar, abrir, clave, barraOculta, mensajes, enviar };
  }

  it('no aparece sin sesión, sin acceso, sin la clave abierta ni donde manda la grabación de la consulta', async () => {
    for (const caso of [{ usuario: null }, { habilitado: false }, { oculta: true }]) {
      expect((await mostrar(caso)).burbuja()).toBeNull();
      TestBed.resetTestingModule();
    }
    const { burbuja, clave, fixture } = await mostrar();
    expect(burbuja()).not.toBeNull();
    clave.set(null);
    await fixture.whenStable();
    expect(burbuja()).toBeNull();
  });

  it('abre el chat con Grabar como acción principal, sin empezar a grabar, y cierra con "Cerrar" o tocando afuera', async () => {
    const { burbuja, ventana, tocar, abrir, fixture } = await mostrar();
    expect(ventana().open).toBe(false);
    await abrir();
    expect(ventana().open).toBe(true);
    expect(burbuja()!.getAttribute('aria-expanded')).toBe('true');
    expect(ventana().querySelector('app-nota-de-voz button')!.textContent).toContain('Grabar');
    expect(grabadora.iniciar).not.toHaveBeenCalled();
    ventana().querySelector('h2')!.click();
    expect(ventana().open).toBe(true);
    await tocar('Cerrar');
    expect(ventana().open).toBe(false);
    await abrir();
    ventana().click();
    await fixture.whenStable();
    expect(ventana().open).toBe(false);
    expect(burbuja()!.getAttribute('aria-expanded')).toBe('false');
  });

  it('al volver a abrirlo siguen la conversación y lo que estaba escribiendo', async () => {
    const { ventana, tocar, abrir, mensajes } = await mostrar();
    mensajes.set([{ id: '0', autor: 'ia', texto: 'Hoy ves a Juan.', creado: null }]);
    await abrir();
    await tocar('Escribir');
    const caja = ventana().querySelector('textarea')!;
    caja.value = 'Agendá a';
    caja.dispatchEvent(new Event('input'));
    await tocar('Cerrar');
    await abrir();
    expect(ventana().textContent).toContain('Hoy ves a Juan.');
    expect(ventana().querySelector('textarea')!.value).toBe('Agendá a');
  });

  it('R8: cerrar mientras graba pregunta antes; si cierra, apaga el micrófono y no transcribe', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { ventana, tocar, abrir, enviar } = await mostrar();
    await abrir();
    await tocar('Grabar');
    await tocar('Cerrar');
    expect(confirmar).toHaveBeenCalledWith(MENSAJE_SALIR_GRABANDO);
    expect(ventana().open).toBe(true);
    // Escape o el botón atrás de Android
    const escape = new Event('cancel', { cancelable: true });
    ventana().dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(grabadora.detener).not.toHaveBeenCalled();
    confirmar.mockReturnValue(true);
    await tocar('Cerrar');
    expect(ventana().open).toBe(false);
    expect(grabadora.detener).toHaveBeenCalledOnce();
    expect(enviar).not.toHaveBeenCalled();
    await abrir();
    expect(ventana().querySelector('app-nota-de-voz button')!.textContent).toContain('Grabar');
  });

  it('si el permiso del micrófono llega con el chat ya cerrado, no queda grabando', async () => {
    let permitir!: () => void;
    grabadora.iniciar.mockReturnValue(new Promise<void>((r) => (permitir = r)));
    const { fixture, ventana, tocar, abrir } = await mostrar();
    await abrir();
    await tocar('Grabar');
    const sigue = grabadora.iniciar.mock.calls[0][0];
    expect(sigue()).toBe(true);
    await tocar('Cerrar');
    expect(sigue()).toBe(false);
    permitir();
    await abrir();
    await fixture.whenStable();
    expect(ventana().querySelector('app-nota-de-voz button')!.textContent).toContain('Grabar');
  });

  it('si cierra el chat antes de que la orden termine, no la saca de donde está: queda el botón para ir', async () => {
    const { fixture, ventana, tocar, abrir, enviar } = await mostrar();
    const router = TestBed.inject(Router);
    let terminar!: (destino: object) => void;
    enviar.mockReturnValue(new Promise((resolve) => (terminar = resolve)));
    await abrir();
    await tocar('¿A quién veo hoy?');
    await tocar('Enviar');
    await tocar('Cerrar');
    terminar({ ruta: ['/pacientes', 'pj', 'consultas', 'nueva'], queryParams: {} });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(router.url).toBe('/');
    await abrir();
    await tocar('Ir a la consulta');
    await vi.waitFor(() => expect(router.url).toBe('/pacientes/pj/consultas/nueva'));
    expect(ventana().open).toBe(false);
  });

  it('recargar la página mientras graba avisa antes', async () => {
    const { tocar, abrir } = await mostrar();
    await abrir();
    const recargar = () => {
      const evento = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(evento);
      return evento.defaultPrevented;
    };
    expect(recargar()).toBe(false);
    await tocar('Grabar');
    expect(recargar()).toBe(true);
  });

  it('ir a otra pantalla cierra el chat, salvo que esté grabando', async () => {
    const { ventana, tocar, abrir, barraOculta, fixture } = await mostrar();
    const router = TestBed.inject(Router);
    await abrir();
    await router.navigateByUrl('/agenda');
    expect(ventana().open).toBe(false);
    await fixture.whenStable();
    await abrir();
    await tocar('Grabar');
    await router.navigateByUrl('/pacientes/p1/consultas/c1');
    barraOculta.set(true);
    await fixture.whenStable();
    expect(ventana().open).toBe(true);
    expect(grabadora.detener).not.toHaveBeenCalled();
  });

  it('si la clave se bloquea grabando, apaga el micrófono y vuelve cerrado', async () => {
    const { elemento, tocar, abrir, clave, fixture, ventana } = await mostrar();
    await abrir();
    await tocar('Grabar');
    clave.set(null);
    await fixture.whenStable();
    expect(elemento.querySelector('dialog')).toBeNull();
    expect(grabadora.detener).toHaveBeenCalledOnce();
    clave.set({});
    await fixture.whenStable();
    expect(ventana().open).toBe(false);
  });
});

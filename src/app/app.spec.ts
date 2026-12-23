import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { App } from './app';
import { SesionService } from './auth/sesion.service';
import { SinAcceso } from './auth/sin-acceso';
import { ClaveService } from './cifrado/clave.service';
import { UsoIaService } from './ia/uso-ia.service';

describe('App', () => {
  function crear(usuario: unknown, habilitado = false, llamadas = 23) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SesionService, useValue: { usuario: signal(usuario), habilitado: signal(habilitado), cerrarSesion: vi.fn() } },
        { provide: ClaveService, useValue: { clave: signal({}) } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(llamadas) } },
      ],
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('sin encabezado: la navegación está en la barra', () => {
    const elemento = crear({ displayName: 'Dra. Prueba' }, true);
    expect(elemento.querySelector('header')).toBeNull();
    expect(elemento.querySelector('nav.barra')).not.toBeNull();
  });

  it('si una pantalla no se puede abrir (sin señal) lo dice, y Reintentar la abre', async () => {
    // jsdom no implementa <dialog>; el Menú se cierra al navegar
    HTMLDialogElement.prototype.close ??= () => {};
    crear({}, true);
    const router = TestBed.inject(Router);
    let falla = true;
    router.resetConfig([{ path: 'agenda', component: SinAcceso, canActivate: [() => (falla ? Promise.reject(new Error('offline')) : true)] }]);
    const fixture = TestBed.createComponent(App);
    const elemento = fixture.nativeElement as HTMLElement;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await router.navigateByUrl('/agenda').catch(() => undefined);
    await fixture.whenStable();
    expect(elemento.querySelector('app-no-cargo')!.textContent).toContain('No se pudo abrir la pantalla.');
    falla = false;
    elemento.querySelector<HTMLButtonElement>('app-no-cargo button')!.click();
    await vi.waitFor(() => expect(router.url).toBe('/agenda'));
    await fixture.whenStable();
    expect(elemento.querySelector('app-no-cargo')).toBeNull();
  });

  it('R13: el uso de IA aparece en pantalla solo como aviso, desde el 80 %, y solo a médicos habilitados', () => {
    const texto = (usuario: unknown, habilitado: boolean, llamadas: number) => {
      TestBed.resetTestingModule();
      const elemento = crear(usuario, habilitado, llamadas);
      return elemento.querySelector(':scope > app-indicador-uso')?.textContent?.trim() ?? '';
    };
    expect(texto({}, true, 399)).toBe('');
    expect(texto({}, true, 400)).toBe('IA hoy: 400 de 500 (queda poco)');
    expect(texto({}, false, 450)).toBe('');
  });
});

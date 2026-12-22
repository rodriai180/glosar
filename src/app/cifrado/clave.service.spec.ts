import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { Bytes, Firestore } from '@angular/fire/firestore';
import { Router } from '@angular/router';
import { RegistroService } from '../registro/registro.service';
import { envolver, nuevaClave } from './cifrado';
import {
  ClaveService,
  FRASE_PROVISORIA,
  ITERACIONES_PROVISORIA,
  MINUTOS_SIN_USO,
} from './clave.service';

describe('ClaveService: tiempo sin uso', () => {
  const navigate = vi.fn();

  async function desbloqueada(conFrase = 'frase de prueba') {
    TestBed.configureTestingModule({
      providers: [
        { provide: Firestore, useValue: {} },
        { provide: Auth, useValue: {} },
        { provide: RegistroService, useValue: {} },
        { provide: Router, useValue: { navigate, url: '/pacientes/p1' } },
      ],
    });
    const servicio = TestBed.inject(ClaveService);
    const { sal, iteraciones, claveEnvuelta } = await envolver(
      await nuevaClave(),
      conFrase,
      conFrase === FRASE_PROVISORIA ? ITERACIONES_PROVISORIA : 1000,
    );
    const frase = {
      sal: Bytes.fromUint8Array(sal),
      iteraciones,
      claveEnvuelta: Bytes.fromUint8Array(claveEnvuelta),
    };
    vi.spyOn(servicio as never as { leer: () => Promise<unknown> }, 'leer').mockResolvedValue({
      frase,
    });
    if (conFrase === FRASE_PROVISORIA) expect(await servicio.abrirSinFrase()).toBe(true);
    else await servicio.desbloquear(conFrase);
    return servicio;
  }

  beforeEach(() => {
    navigate.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it('a los 30 minutos sin tocar nada se olvida la clave y se vuelve a pedir la frase', async () => {
    const servicio = await desbloqueada();
    vi.useFakeTimers();
    servicio.enUso();
    vi.advanceTimersByTime(MINUTOS_SIN_USO * 60_000 - 1);
    expect(servicio.clave()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(servicio.clave()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/desbloquear'], {
      queryParams: { volver: '/pacientes/p1' },
    });
  });

  it('cada toque reinicia la cuenta', async () => {
    const servicio = await desbloqueada();
    vi.useFakeTimers();
    servicio.enUso();
    vi.advanceTimersByTime(20 * 60_000);
    document.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(20 * 60_000);
    expect(servicio.clave()).not.toBeNull();
  });

  it('con la frase provisoria no se bloquea por tiempo: no hay frase que pedir', async () => {
    const servicio = await desbloqueada(FRASE_PROVISORIA);
    expect(servicio.sinFrase()).toBe(true);
    vi.useFakeTimers();
    servicio.enUso();
    vi.advanceTimersByTime(MINUTOS_SIN_USO * 60_000);
    expect(servicio.clave()).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('con una frase propia, abrir sin frase no desbloquea', async () => {
    const servicio = await desbloqueada();
    servicio.olvidar();
    expect(await servicio.abrirSinFrase()).toBe(false);
    expect(servicio.clave()).toBeNull();
    expect(servicio.sinFrase()).toBe(false);
  });

  it('olvidar borra la clave al momento (cerrar sesión)', async () => {
    const servicio = await desbloqueada();
    servicio.olvidar();
    expect(servicio.clave()).toBeNull();
    expect(() => servicio.usar()).toThrow();
  });
});

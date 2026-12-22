import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { PacientesService } from '../pacientes/pacientes.service';
import {
  borrarCuentas,
  emuladores,
  entornoDePrueba,
  habilitar,
  hasta,
} from '../testing/emuladores';
import { SecretoIncorrecto } from './cifrado';
import { ClaveService } from './clave.service';

const { auth, providers, iniciarSesion } = emuladores('clave-emu');

// Con la ClaveService real (no la de prueba de testing/emuladores.ts), con la frase y el código de recuperación
describe('ClaveService contra los emuladores', () => {
  let env: RulesTestEnvironment;
  const FRASE = 'la frase de prueba de la médica';

  // Cada TestBed nuevo es como abrir la app en otro dispositivo: sin la clave en memoria
  function abrirApp() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [providers, ClaveService] });
    return { clave: TestBed.inject(ClaveService), pacientes: TestBed.inject(PacientesService) };
  }

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('la médica crea su frase y desde otro dispositivo, con la misma frase, ve sus pacientes', async () => {
    const primero = abrirApp();
    expect(await primero.clave.existe()).toBe(false);
    const codigo = await primero.clave.crear(FRASE);
    expect(codigo).toMatch(/^(\w{4}-){4}\w{4}$/);
    await primero.pacientes.crear({
      nombre: 'José Martínez',
      documento: '3.210.987-6',
      fechaNacimiento: null,
      telefono: null,
      email: null,
      direccion: null,
    });

    const otro = abrirApp();
    expect(await otro.clave.existe()).toBe(true);
    expect(otro.clave.clave()).toBeNull();
    await expect(otro.clave.desbloquear('una frase equivocada')).rejects.toBeInstanceOf(
      SecretoIncorrecto,
    );
    await otro.clave.desbloquear(FRASE);
    const [jose] = await hasta(otro.pacientes.pacientes(), (l) => l.length === 1);
    expect(jose.nombre).toBe('José Martínez');
  });

  it('sin frase propia la app se abre sola; al crear la frase, lo ya cargado queda protegido con ella', async () => {
    const primero = abrirApp();
    expect(await primero.clave.abrirSinFrase()).toBe(true);
    expect(primero.clave.sinFrase()).toBe(true);
    await primero.pacientes.crear({
      nombre: 'José Martínez',
      documento: '3.210.987-6',
      fechaNacimiento: null,
      telefono: null,
      email: null,
      direccion: null,
    });

    const otro = abrirApp();
    expect(await otro.clave.abrirSinFrase()).toBe(true);
    const codigo = await otro.clave.crearFrase(FRASE);
    expect(otro.clave.sinFrase()).toBe(false);

    const despues = abrirApp();
    expect(await despues.clave.abrirSinFrase()).toBe(false);
    expect(despues.clave.clave()).toBeNull();
    await despues.clave.desbloquear(FRASE);
    const [jose] = await hasta(despues.pacientes.pacientes(), (l) => l.length === 1);
    expect(jose.nombre).toBe('José Martínez');
    await abrirApp().clave.recuperar(codigo, 'otra frase más larga');
    // Varias derivaciones de 600.000 iteraciones: tarda más que el límite por defecto
  }, 30_000);

  it('el código de recuperación desbloquea, permite crear una frase nueva y sirve una sola vez', async () => {
    const codigo = await abrirApp().clave.crear(FRASE);

    const { clave } = abrirApp();
    await expect(
      clave.recuperar('XXXX-XXXX-XXXX-XXXX-XXXX', 'una frase nueva y larga'),
    ).rejects.toBeInstanceOf(SecretoIncorrecto);
    const codigoNuevo = await clave.recuperar(
      codigo.toLowerCase().replaceAll('-', ' '),
      'una frase nueva y larga',
    );
    expect(codigoNuevo).not.toBe(codigo);
    expect(clave.clave()).not.toBeNull();

    const despues = abrirApp().clave;
    await expect(despues.desbloquear(FRASE)).rejects.toBeInstanceOf(SecretoIncorrecto);
    await expect(despues.recuperar(codigo, 'otra frase más larga')).rejects.toBeInstanceOf(
      SecretoIncorrecto,
    );
    await despues.desbloquear('una frase nueva y larga');
    expect(despues.clave()).not.toBeNull();
  });

  it('en Firestore la clave está solo envuelta; crear y recuperar quedan en el registro de accesos', async () => {
    const codigo = await abrirApp().clave.crear(FRASE);
    await abrirApp().clave.recuperar(codigo, 'una frase nueva y larga');
    const uid = auth.currentUser!.uid;
    let clave: object = {};
    let registro: string[][] = [];
    await env.withSecurityRulesDisabled(async (c) => {
      clave = (await getDoc(doc(c.firestore(), 'claves', uid))).data()!;
      registro = (await getDocs(collection(c.firestore(), 'registro'))).docs.map((d) => [
        d.data()['accion'],
        d.data()['entidad'],
      ]);
    });
    expect(Object.keys(clave).sort()).toEqual([
      'actualizado',
      'creado',
      'frase',
      'ownerId',
      'recuperacion',
    ]);
    expect(registro.sort()).toEqual([
      ['crear', 'clave'],
      ['editar', 'clave'],
    ]);
  });
});

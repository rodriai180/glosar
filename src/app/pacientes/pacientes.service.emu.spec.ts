import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, doc, getDoc } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { coincide } from './busqueda';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import { PacientesService } from './pacientes.service';

const { auth, providers, iniciarSesion } = emuladores('pacientes-emu');

describe('PacientesService contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let pacientes: PacientesService;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test', 'otra@glosar.test');
    TestBed.configureTestingModule({ providers: [providers] });
    pacientes = TestBed.inject(PacientesService);
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  const datos = (nombre: string) => ({ nombre, documento: '1.234.567-8', fechaNacimiento: null, telefono: null, email: null, direccion: null });

  it('crea un paciente y lo muestra en la lista, ordenada por nombre en el cliente', async () => {
    await pacientes.crear(datos('Mario Suárez'));
    const id = await pacientes.crear(datos('Ana Pérez'));
    const lista = await hasta(pacientes.pacientes(), (l) => l.length === 2);
    expect(lista.map((p) => p.nombre)).toEqual(['Ana Pérez', 'Mario Suárez']);
    expect((await firstValueFrom(pacientes.paciente(id)))?.ownerId).toBe(auth.currentUser!.uid);
  });

  it('en Firestore el nombre, el documento y el contacto no aparecen en claro', async () => {
    const id = await pacientes.crear({ nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: '1980-03-05', telefono: '099 111 222', email: 'ana@ejemplo.test', direccion: 'Calle Falsa 123' });
    let guardado: Record<string, unknown> = {};
    await env.withSecurityRulesDisabled(async (c) => {
      guardado = (await getDoc(doc(c.firestore(), 'pacientes', id))).data()!;
    });
    expect(Object.keys(guardado).sort()).toEqual(['creado', 'datos', 'ownerId']);
    const bytes = new TextDecoder('latin1').decode((guardado['datos'] as Bytes).toUint8Array());
    for (const claro of ['Ana', 'Pérez', '1.234.567', '099', 'ana@', 'Falsa', '1980']) expect(bytes).not.toContain(claro);
  });

  it('la búsqueda "jose" encuentra a "José" con los datos cifrados', async () => {
    await pacientes.crear(datos('José Martínez'));
    await pacientes.crear(datos('Ana Pérez'));
    const lista = await hasta(pacientes.pacientes(), (l) => l.length === 2);
    expect(lista.filter((p) => coincide(p, 'jose')).map((p) => p.nombre)).toEqual(['José Martínez']);
  });

  it('otra médica no ve los pacientes ajenos', async () => {
    await pacientes.crear(datos('Ana Pérez'));
    await auth.signOut();
    await iniciarSesion('otra@glosar.test');
    expect(await firstValueFrom(pacientes.pacientes())).toEqual([]);
  });

  it('el chat general guarda los mensajes en orden', async () => {
    const id = await pacientes.crear(datos('Ana Pérez'));
    await pacientes.enviarMensaje(id, 'Primero');
    await pacientes.enviarMensaje(id, 'Segundo');
    const mensajes = await hasta(pacientes.mensajes(id), (l) => l.length === 2 && l.every((m) => m.creado));
    expect(mensajes.map((m) => [m.autor, m.texto])).toEqual([
      ['medica', 'Primero'],
      ['medica', 'Segundo'],
    ]);
  });
});

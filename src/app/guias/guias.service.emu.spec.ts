import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs } from 'firebase/firestore';
import { IaService } from '../ia/ia.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import { LARGO_FRAGMENTO } from './guias';
import { GuiasService } from './guias.service';

const { auth, providers, iniciarSesion } = emuladores('guias-emu');

describe('Guías contra los emuladores', () => {
  let env: RulesTestEnvironment;

  async function contar(ruta: string) {
    let cantidad = 0;
    await env.withSecurityRulesDisabled(async (contexto) => {
      cantidad = (await getDocs(collection(contexto.firestore(), ruta))).size;
    });
    return cantidad;
  }

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    TestBed.configureTestingModule({ providers: [providers, { provide: IaService, useValue: {} }] });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('guarda una guía larga con sus fragmentos en un lote, la lista por año y la borra entera', async () => {
    const servicio = TestBed.inject(GuiasService);
    const seccion = (n: number) => `# Sección ${n}\n${'Texto ficticio de la guía. '.repeat(LARGO_FRAGMENTO / 20)}`;
    const id = await servicio.crear({ nombre: 'Hipertensión', sociedad: 'ESC', anio: 2024, especialidad: 'Cardiología' }, Array.from({ length: 40 }, (_, i) => seccion(i)).join('\n\n'));
    await servicio.crear({ nombre: 'Caídas', sociedad: 'AGS', anio: 2026, especialidad: 'Geriatría' }, '# Prevención\nEjercicio de equilibrio.');

    const guias = await hasta(servicio.guias(), (l) => l.length === 2);
    expect(guias.map((g) => g.nombre)).toEqual(['Caídas', 'Hipertensión']);
    const fragmentos = guias[1].fragmentos;
    expect(fragmentos).toBeGreaterThanOrEqual(40);
    const conFragmentos = await servicio.conFragmentos();
    expect(conFragmentos[1].fragmentos.map((f) => f.orden)).toEqual([...Array(fragmentos).keys()]);
    expect(conFragmentos[0].fragmentos).toEqual([{ orden: 0, seccion: 'Prevención', texto: 'Ejercicio de equilibrio.' }]);

    await servicio.borrar(id);
    await hasta(servicio.guias(), (l) => l.length === 1);
    expect((await servicio.conFragmentos()).map((g) => g.guia.nombre)).toEqual(['Caídas']);
    expect(await contar(`guias/${id}/fragmentos`)).toBe(0);
    let acciones: string[] = [];
    await env.withSecurityRulesDisabled(async (contexto) => {
      acciones = (await getDocs(collection(contexto.firestore(), 'registro'))).docs.filter((d) => d.data()['entidad'] === 'guia').map((d) => d.data()['accion']);
    });
    expect(acciones.sort()).toEqual(['borrar', 'crear', 'crear']);
  });
});

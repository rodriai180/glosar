import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { Seccion } from '../shared/modelo';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import { PlantillasService } from './plantillas.service';
import { DE_TIPO, PLANTILLAS_DE_TIPO } from './tipos';

const { auth, providers, iniciarSesion } = emuladores('plantillas-emu');

describe('PlantillasService contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let plantillas: PlantillasService;
  const secciones: Seccion[] = [{ titulo: 'Motivo', instruccion: 'Por qué consulta', campos: [{ nombre: 'ABVD', tipo: 'escala', escala: 'barthel' }] }];

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test', 'otra@glosar.test');
    TestBed.configureTestingModule({ providers: [providers, provideRouter([])] });
    plantillas = TestBed.inject(PlantillasService);
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  const lista = (cantidad: number) => hasta(plantillas.plantillas(), (l) => l.length === cantidad);

  it('las de los tipos de historia siempre están, primeras de la lista', async () => {
    expect(await lista(4)).toEqual(DE_TIPO);
    await plantillas.crear({ nombre: 'Control pediátrico', tipoHistoria: null, secciones });
    expect((await lista(5)).map((p) => p.nombre).at(-1)).toBe('Control pediátrico');
  });

  it('crea, edita y borra una plantilla propia por secciones', async () => {
    const id = await plantillas.crear({ nombre: 'Control', tipoHistoria: 'Medicina interna', secciones });
    expect((await lista(5))[4]).toEqual({ id, nombre: 'Control', tipoHistoria: 'Medicina interna', secciones });

    await plantillas.actualizar(id, { nombre: 'Control anual', tipoHistoria: null, secciones: [] });
    expect(await hasta(plantillas.plantilla(id), (p) => p?.nombre === 'Control anual')).toMatchObject({ tipoHistoria: null, secciones: [] });

    await plantillas.borrar(id);
    expect(await lista(4)).toEqual(DE_TIPO);
  });

  it('una plantilla de texto de la v1 se abre como una sección y al guardarla pasa a secciones', async () => {
    let id = '';
    await env.withSecurityRulesDisabled(async (c) => {
      id = (await addDoc(collection(c.firestore(), 'plantillas'), { ownerId: auth.currentUser!.uid, nombre: 'Vieja', contenido: 'Peso:\nTalla:', creado: serverTimestamp() })).id;
    });
    expect(await hasta(plantillas.plantilla(id), (p) => !!p)).toEqual({ id, nombre: 'Vieja', tipoHistoria: null, secciones: [{ titulo: 'Informe', instruccion: 'Peso:\nTalla:', campos: [] }] });

    await plantillas.actualizar(id, { nombre: 'Vieja', tipoHistoria: null, secciones });
    await env.withSecurityRulesDisabled(async (c) => {
      const guardada = (await getDoc(doc(c.firestore(), 'plantillas', id))).data()!;
      expect(guardada['contenido']).toBeUndefined();
      expect(guardada['secciones']).toEqual(secciones);
    });
  });

  it('otra médica no ve las plantillas ajenas', async () => {
    await plantillas.crear({ nombre: 'Mía', tipoHistoria: null, secciones });
    await auth.signOut();
    await iniciarSesion('otra@glosar.test');
    expect(await lista(4)).toEqual(DE_TIPO);
  });

  it('elige la plantilla que se propone para un tipo; sin elegir, la del código', async () => {
    const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'].id;
    expect((await hasta(plantillas.porTipo(), () => true))['Geriatría (VGI)']).toBe(vgi);
    const id = await plantillas.crear({ nombre: 'VGI corta', tipoHistoria: 'Geriatría (VGI)', secciones });

    await plantillas.elegirParaTipo('Geriatría (VGI)', id);
    const porTipo = await hasta(plantillas.porTipo(), (p) => p['Geriatría (VGI)'] === id);
    expect(porTipo['Medicina interna']).toBe(PLANTILLAS_DE_TIPO['Medicina interna'].id);
    await env.withSecurityRulesDisabled(async (c) => {
      const medico = await getDoc(doc(c.firestore(), 'medicos', 'medica@glosar.test'));
      expect(medico.data()?.['plantillasPorTipo']).toEqual({ 'Geriatría (VGI)': id });
    });
  });
});

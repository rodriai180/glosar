import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import { PLANTILLA_POR_DEFECTO, PlantillasService } from './plantillas.service';

const { auth, providers, iniciarSesion } = emuladores('plantillas-emu');

describe('PlantillasService contra los emuladores', () => {
  let env: RulesTestEnvironment;
  let plantillas: PlantillasService;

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

  const nombres = (cantidad: number) => hasta(plantillas.plantillas(), (l) => l.length === cantidad);

  it('la plantilla por defecto siempre está disponible, primera de la lista', async () => {
    expect(await nombres(1)).toEqual([PLANTILLA_POR_DEFECTO]);
    await plantillas.crear({ nombre: 'Control pediátrico', contenido: 'Peso:\nTalla:' });
    expect((await nombres(2)).map((p) => p.nombre)).toEqual(['Plantilla por defecto', 'Control pediátrico']);
  });

  it('crea, edita y borra una plantilla propia', async () => {
    const id = await plantillas.crear({ nombre: 'Control', contenido: 'Motivo:' });
    expect((await nombres(2))[1]).toMatchObject({ id, nombre: 'Control', contenido: 'Motivo:' });

    await plantillas.actualizar(id, { nombre: 'Control anual', contenido: 'Motivo:\nPlan:' });
    expect(await hasta(plantillas.plantilla(id), (p) => p?.nombre === 'Control anual')).toMatchObject({ contenido: 'Motivo:\nPlan:' });

    await plantillas.borrar(id);
    expect(await nombres(1)).toEqual([PLANTILLA_POR_DEFECTO]);
  });

  it('otra médica no ve las plantillas ajenas', async () => {
    await plantillas.crear({ nombre: 'Mía', contenido: 'Motivo:' });
    await auth.signOut();
    await iniciarSesion('otra@glosar.test');
    expect(await nombres(1)).toEqual([PLANTILLA_POR_DEFECTO]);
  });

  it('elige la predeterminada; la de por defecto se guarda como null', async () => {
    expect(await hasta(plantillas.predeterminada(), () => true)).toBe(PLANTILLA_POR_DEFECTO.id);
    const id = await plantillas.crear({ nombre: 'Control', contenido: 'Motivo:' });

    await plantillas.elegirPredeterminada(id);
    expect(await hasta(plantillas.predeterminada(), (p) => p === id)).toBe(id);

    await plantillas.elegirPredeterminada(PLANTILLA_POR_DEFECTO.id);
    expect(await hasta(plantillas.predeterminada(), (p) => p === PLANTILLA_POR_DEFECTO.id)).toBe(PLANTILLA_POR_DEFECTO.id);
    await env.withSecurityRulesDisabled(async (contexto) => {
      const medico = await getDoc(doc(contexto.firestore(), 'medicos', 'medica@glosar.test'));
      expect(medico.data()?.['plantillaPredeterminadaId']).toBeNull();
    });
  });
});

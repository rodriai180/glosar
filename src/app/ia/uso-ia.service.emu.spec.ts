import { Seudonimos } from '../shared/seudonimos';
import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta } from '../testing/emuladores';
import { IaService, MODELO_IA } from './ia.service';
import { fechaPacifico } from './uso-ia';
import { UsoIaService } from './uso-ia.service';

const { auth, providers, iniciarSesion } = emuladores('uso-ia-emu');

describe('Uso de IA contra los emuladores', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    const generateContent = async () => ({ response: { text: () => '4' } });
    TestBed.configureTestingModule({ providers: [providers, { provide: MODELO_IA, useValue: { generateContent } }] });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('cada llamada simulada a la IA suma 1 al contador del día', async () => {
    const ia = TestBed.inject(IaService);
    await ia.preguntar('2+2', new Seudonimos());
    await ia.preguntar('2+2', new Seudonimos());

    expect(await hasta(TestBed.inject(UsoIaService).llamadasHoy(), (n) => n === 2)).toBe(2);
    await env.withSecurityRulesDisabled(async (contexto) => {
      const uid = auth.currentUser!.uid;
      const fecha = fechaPacifico();
      const uso = await getDoc(doc(contexto.firestore(), 'usoIa', `${uid}_${fecha}`));
      expect(uso.data()).toEqual({ ownerId: uid, fecha, llamadas: 2 });
    });
  });

  it('sin llamadas el contador de hoy es 0', async () => {
    // Espera el valor del servidor: la caché local puede traer el contador del test anterior
    expect(await hasta(TestBed.inject(UsoIaService).llamadasHoy(), (n) => n === 0)).toBe(0);
  });
});

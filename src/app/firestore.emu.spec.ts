import { assertFails, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

describe('Firestore en el emulador', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-glosar',
      firestore: { host: '127.0.0.1', port: 8080 },
    });
  });

  afterEach(() => env.clearFirestore());
  afterAll(() => env.cleanup());

  it('escribe un documento y lo lee de vuelta', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const ref = doc(context.firestore(), 'pruebas/conexion');
      await setDoc(ref, { mensaje: 'hola' });
      expect((await getDoc(ref)).data()).toEqual({ mensaje: 'hola' });
    });
  });

  it('las reglas rechazan colecciones que no están en el modelo', async () => {
    const firestore = env.authenticatedContext('alguien').firestore();
    await assertFails(setDoc(doc(firestore, 'pruebas/conexion'), { mensaje: 'hola' }));
  });
});

import { cifrar, descifrar, nuevaClave } from '../cifrado/cifrado';
import { partir, TAMANO_TROZO, unir } from './trozos';

describe('trozos', () => {
  it('una foto cifrada y partida en trozos se reconstruye idéntica', async () => {
    const foto = new Uint8Array(2 * TAMANO_TROZO + 1234).map((_, i) => (i * 31) % 256);
    const clave = await nuevaClave();
    const trozos = await Promise.all(partir(foto).map((trozo) => cifrar(clave, trozo)));
    expect(trozos).toHaveLength(3);
    expect(Math.max(...trozos.map((t) => t.length))).toBeLessThan(900 * 1024);
    const reconstruida = unir(await Promise.all(trozos.map((trozo) => descifrar(clave, trozo))));
    expect(reconstruida).toEqual(foto);
  });

  it('un archivo chico va en un solo trozo', () => {
    expect(partir(new Uint8Array(10))).toHaveLength(1);
  });
});

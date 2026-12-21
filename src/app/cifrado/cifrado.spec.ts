import {
  cifrarJson,
  descifrarJson,
  desenvolver,
  envolver,
  normalizarCodigo,
  nuevaClave,
  nuevoCodigo,
  SecretoIncorrecto,
} from './cifrado';

describe('cifrado', () => {
  const datos = { nombre: 'José Martínez', documento: '3.210.987-6' };
  const comoTexto = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

  it('cifrar y descifrar devuelve el original, sin el texto en claro y con un IV distinto cada vez', async () => {
    const clave = await nuevaClave();
    const una = await cifrarJson(clave, datos);
    const otra = await cifrarJson(clave, datos);
    expect(await descifrarJson(clave, una)).toEqual(datos);
    expect(comoTexto(una)).not.toContain('Mart');
    expect(comoTexto(una)).not.toContain('3.210');
    expect(una.subarray(0, 12)).not.toEqual(otra.subarray(0, 12));
  });

  it('con la frase correcta se recupera la clave de datos; con otra falla con SecretoIncorrecto', async () => {
    const clave = await nuevaClave();
    const cifrado = await cifrarJson(clave, datos);
    const envoltorio = await envolver(clave, 'mi frase de prueba larga');
    expect(envoltorio.iteraciones).toBe(600_000);
    expect(
      await descifrarJson(await desenvolver(envoltorio, 'mi frase de prueba larga'), cifrado),
    ).toEqual(datos);
    await expect(desenvolver(envoltorio, 'otra frase cualquiera')).rejects.toBeInstanceOf(
      SecretoIncorrecto,
    );
  });

  it('la clave desbloqueada no se puede exportar, salvo para volver a envolverla al recuperar', async () => {
    const envoltorio = await envolver(await nuevaClave(), 'frase', 1000);
    expect((await desenvolver(envoltorio, 'frase')).extractable).toBe(false);
    expect((await desenvolver(envoltorio, 'frase', true)).extractable).toBe(true);
  });

  it('el código de recuperación son 20 caracteres sin O, I, L ni U, y se acepta escrito de cualquier forma', () => {
    const codigo = nuevoCodigo();
    expect(codigo).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
    expect(nuevoCodigo()).not.toBe(codigo);
    expect(normalizarCodigo(' ab12-cd34 ef56 ')).toBe('AB12CD34EF56');
  });
});

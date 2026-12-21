// Cifrado en el celular con Web Crypto. Formato en docs/MODELO_DATOS.md ("Formato cifrado" y claves/{uid}):
// cada campo cifrado es IV (12 bytes) + texto cifrado con AES-GCM 256, y la clave de datos se guarda
// cifrada con una clave derivada (PBKDF2-SHA256) de la frase secreta o del código de recuperación.

export const ITERACIONES = 600_000;
const AES = { name: 'AES-GCM', length: 256 } as const;

export interface EnvoltorioCrudo {
  sal: Uint8Array;
  iteraciones: number;
  claveEnvuelta: Uint8Array;
}

// AES-GCM no descifra con otra clave: así se sabe que la frase o el código no son los correctos
export class SecretoIncorrecto extends Error {}

// Extraíble, para poder envolverla con la frase y con el código
export function nuevaClave() {
  return crypto.subtle.generateKey(AES, true, ['encrypt', 'decrypt']);
}

export async function cifrar(clave: CryptoKey, datos: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos as BufferSource),
  );
  const resultado = new Uint8Array(iv.length + cifrado.length);
  resultado.set(iv);
  resultado.set(cifrado, iv.length);
  return resultado;
}

export async function descifrar(clave: CryptoKey, cifrado: Uint8Array) {
  return new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: cifrado.subarray(0, 12) as BufferSource },
      clave,
      cifrado.subarray(12) as BufferSource,
    ),
  );
}

export async function cifrarJson(clave: CryptoKey, valor: unknown) {
  return cifrar(clave, new TextEncoder().encode(JSON.stringify(valor)));
}

export async function descifrarJson<T>(clave: CryptoKey, cifrado: Uint8Array): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await descifrar(clave, cifrado)));
}

async function derivar(secreto: string, sal: Uint8Array, iteraciones: number) {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secreto),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sal as BufferSource, iterations: iteraciones },
    base,
    AES,
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function envolver(
  clave: CryptoKey,
  secreto: string,
  iteraciones = ITERACIONES,
): Promise<EnvoltorioCrudo> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cruda = new Uint8Array(await crypto.subtle.exportKey('raw', clave));
  return {
    sal,
    iteraciones,
    claveEnvuelta: await cifrar(await derivar(secreto, sal, iteraciones), cruda),
  };
}

// extraible: solo para volver a envolverla (al recuperar con el código); en el uso normal la clave no se puede exportar
export async function desenvolver(
  { sal, iteraciones, claveEnvuelta }: EnvoltorioCrudo,
  secreto: string,
  extraible = false,
) {
  const derivada = await derivar(secreto, sal, iteraciones);
  const cruda = await descifrar(derivada, claveEnvuelta).catch(() => {
    throw new SecretoIncorrecto();
  });
  return crypto.subtle.importKey('raw', cruda as BufferSource, AES, extraible, [
    'encrypt',
    'decrypt',
  ]);
}

// Código de recuperación: 20 caracteres al azar (100 bits) en grupos de 4. Base32 de Crockford: sin O, I, L ni U,
// para que no se confundan al copiarlo a mano; 32 símbolos, así el módulo no sesga ninguno
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function nuevoCodigo() {
  const caracteres = [...crypto.getRandomValues(new Uint8Array(20))].map(
    (n) => ALFABETO[n % ALFABETO.length],
  );
  return caracteres.join('').match(/.{4}/g)!.join('-');
}

// Se acepta con minúsculas, espacios o sin guiones; el código se envuelve ya normalizado
export function normalizarCodigo(codigo: string) {
  return codigo.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

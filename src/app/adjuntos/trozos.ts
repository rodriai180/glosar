// Firestore no admite documentos de más de 1 MiB y en el plan Spark no hay Storage: el archivo se guarda cifrado
// en trozos. 870 kB sin cifrar quedan por debajo de los 900 kB que aceptan las reglas (el cifrado suma 28 bytes),
// y 5 MB entran en 6 trozos
export const TAMANO_TROZO = 870 * 1024;
export const TAMANO_MAXIMO = 5 * 1024 * 1024;
export const MENSAJE_GRANDE = 'El archivo pesa más de 5 MB. Probá con una foto o un PDF más liviano.';

export function partir(datos: Uint8Array, tamano = TAMANO_TROZO) {
  const trozos: Uint8Array[] = [];
  for (let inicio = 0; inicio < datos.length; inicio += tamano) trozos.push(datos.subarray(inicio, inicio + tamano));
  return trozos;
}

export function unir(trozos: Uint8Array[]) {
  const datos = new Uint8Array(trozos.reduce((total, trozo) => total + trozo.length, 0));
  let posicion = 0;
  for (const trozo of trozos) {
    datos.set(trozo, posicion);
    posicion += trozo.length;
  }
  return datos;
}

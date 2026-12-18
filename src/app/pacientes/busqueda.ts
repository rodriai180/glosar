import { Paciente } from '../shared/modelo';

// Sin tildes ni mayúsculas: "José" y "jose" son iguales
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

// Documento sin puntos, guiones ni espacios: "1.234.567-8" y "12345678" son iguales
const sinSeparadores = (texto: string) => normalizar(texto).replace(/[\s.\-]/g, '');

// Coincide si cada palabra buscada está en el nombre, o si la búsqueda está en el documento. Vacía coincide con todos.
export function coincide(paciente: Pick<Paciente, 'nombre' | 'documento'>, busqueda: string) {
  const nombre = normalizar(paciente.nombre);
  const porNombre = normalizar(busqueda)
    .split(/\s+/)
    .every((palabra) => nombre.includes(palabra));
  const documento = sinSeparadores(busqueda);
  return porNombre || (documento !== '' && sinSeparadores(paciente.documento).includes(documento));
}

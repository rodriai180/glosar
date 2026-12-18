import { coincide } from './busqueda';

describe('Búsqueda de pacientes', () => {
  const pacientes = [
    { nombre: 'José Martínez', documento: '3.210.987-6' },
    { nombre: 'María López', documento: '1.234.567-8' },
    { nombre: 'Juan Pérez', documento: '4.567.890-1' },
  ];
  const buscar = (busqueda: string) => pacientes.filter((p) => coincide(p, busqueda)).map((p) => p.nombre);

  it('ignora tildes y mayúsculas', () => {
    expect(buscar('jose')).toEqual(['José Martínez']);
    expect(buscar('MARÍA')).toEqual(['María López']);
    expect(buscar('perez')).toEqual(['Juan Pérez']);
  });

  it('busca varias palabras en cualquier orden', () => {
    expect(buscar('maria lopez')).toEqual(['María López']);
    expect(buscar('lopez maria')).toEqual(['María López']);
    expect(buscar('  maria   lopez ')).toEqual(['María López']);
    expect(buscar('maria perez')).toEqual([]);
  });

  it('encuentra el documento con o sin puntos y guiones', () => {
    expect(buscar('1.234.567-8')).toEqual(['María López']);
    expect(buscar('12345678')).toEqual(['María López']);
    expect(buscar('1234567-8')).toEqual(['María López']);
    expect(buscar('210987')).toEqual(['José Martínez']);
  });

  it('una búsqueda vacía muestra a todos', () => {
    expect(buscar('')).toHaveLength(3);
    expect(buscar('   ')).toHaveLength(3);
  });

  it('sin coincidencias no devuelve nada', () => {
    expect(buscar('gonzalez')).toEqual([]);
    expect(buscar('999')).toEqual([]);
  });
});

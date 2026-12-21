import { Seudonimos, SeudonimosDeVarios, seudonimosDe } from './seudonimos';

describe('Seudonimos', () => {
  const jose = seudonimosDe({
    nombre: 'José María Rodríguez Peña',
    documento: '12.345.678-9',
    telefono: '099 123 456',
    email: 'jose.rodriguez@ejemplo.test',
    direccion: 'Av. Italia 2345',
  });

  it('"12.345.678-9", "12345678-9" y "123456789" se reemplazan igual', () => {
    expect(jose.ocultar('CI 12.345.678-9, 12345678-9 y 123456789.')).toBe('CI [DOCUMENTO], [DOCUMENTO] y [DOCUMENTO].');
  });

  it('reemplaza el nombre completo, cada palabra sin importar tildes ni mayúsculas, el teléfono, el email y la dirección', () => {
    expect(jose.ocultar('José María Rodríguez Peña refiere dolor. jose vive en av. italia 2345, tel 099123456.')).toBe(
      '[PACIENTE] refiere dolor. [PACIENTE_1] vive en [DIRECCION], tel [TELEFONO].',
    );
    expect(jose.ocultar('Sra. RODRIGUEZ, Pena, escribir a jose.rodriguez@ejemplo.test')).toBe('Sra. [PACIENTE_3], [PACIENTE_4], escribir a [EMAIL]');
  });

  it('no corta palabras ni toca otros números', () => {
    expect(jose.ocultar('Josefina toma 10 mg cada 12 horas; Hb 13,2 el 12/03/2025.')).toBe('Josefina toma 10 mg cada 12 horas; Hb 13,2 el 12/03/2025.');
  });

  it('cada palabra del nombre vuelve como se escribió, también si es una palabra común', () => {
    expect(jose.mostrar(jose.ocultar('José Rodríguez, Sra. Rodríguez'))).toBe('José Rodríguez, Sra. Rodríguez');
    const dolores = seudonimosDe({ nombre: 'María Dolores Blanco', documento: '1', telefono: null, email: null, direccion: null });
    const guardado = dolores.ocultar('Refiere dolores articulares.');
    expect(guardado).toBe('Refiere [PACIENTE_2] articulares.');
    expect(dolores.mostrar(guardado)).toBe('Refiere Dolores articulares.');
  });

  it('en pantalla vuelve el dato real; los marcadores sin dato quedan', () => {
    expect(jose.mostrar('[PACIENTE] ([DOCUMENTO]) vino con [NOMBRE].')).toBe('José María Rodríguez Peña (12.345.678-9) vino con [NOMBRE].');
  });

  it('documentos y teléfonos de menos de 6 dígitos no se reemplazan', () => {
    expect(seudonimosDe({ nombre: 'Ana Gil', documento: '1', telefono: null, email: null, direccion: null }).ocultar('1 comprimido, Ana')).toBe('1 comprimido, [PACIENTE_1]');
  });

  it('recorre los textos de un objeto', () => {
    expect(jose.ocultarTodo({ lista: [{ nombre: 'José Rodríguez', n: 3 }], ok: true })).toEqual({ lista: [{ nombre: '[PACIENTE_1] [PACIENTE_3]', n: 3 }], ok: true });
  });

  it('no toca objetos que no son planos, como las fechas', () => {
    const fecha = new Date(2026, 11, 21);
    expect(jose.mostrarTodo({ texto: '[PACIENTE_1]', fecha }).fecha).toBe(fecha);
  });

  it('sin datos no cambia nada', () => {
    expect(new Seudonimos().ocultar('José 12.345.678-9')).toBe('José 12.345.678-9');
  });

  it('con varios pacientes, cada palabra del nombre tiene su marcador y se mantiene al agregar pacientes', () => {
    const varios = new SeudonimosDeVarios().agregar([
      { nombre: 'María López', documento: '1.234.567-8', telefono: null, email: null, direccion: null },
      { nombre: 'María Pérez', documento: '2.345.678-9', telefono: null, email: null, direccion: null },
    ]);
    expect(varios.ocultar('agendame a maria lopez, CI 1234567-8')).toBe('agendame a [NOMBRE_1] [NOMBRE_2], CI [DOCUMENTO_1]');
    varios.agregar([{ nombre: 'Juan López', documento: '3.456.789-0', telefono: null, email: null, direccion: null }]);
    expect(varios.ocultar('Juan y María Pérez')).toBe('[NOMBRE_4] y [NOMBRE_1] [NOMBRE_3]');
    expect(varios.mostrar('[NOMBRE_1] [NOMBRE_3] ([DOCUMENTO_2])')).toBe('María Pérez (2.345.678-9)');
  });
});

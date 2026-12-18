import { normalizar, sinMarkdown } from './texto';

describe('texto', () => {
  it('normaliza tildes y mayúsculas', () => {
    expect(normalizar('José PÉREZ')).toBe('jose perez');
  });

  it('saca el markdown', () => {
    expect(sinMarkdown('## Resumen\n**Ana Pérez**, 46 años.\n* Control el `02/12`\n- Dolor lumbar')).toBe('Resumen\nAna Pérez, 46 años.\n- Control el 02/12\n- Dolor lumbar');
  });
});

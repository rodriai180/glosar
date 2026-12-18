import { fechaPacifico } from './uso-ia';

describe('fechaPacifico', () => {
  it('cambia de día a la medianoche del Pacífico en invierno (UTC-8)', () => {
    expect(fechaPacifico(new Date('2026-12-18T07:59:59Z'))).toBe('2026-12-17');
    expect(fechaPacifico(new Date('2026-12-18T08:00:00Z'))).toBe('2026-12-18');
  });

  it('cambia de día a la medianoche del Pacífico en verano (UTC-7)', () => {
    expect(fechaPacifico(new Date('2026-07-01T06:59:59Z'))).toBe('2026-06-30');
    expect(fechaPacifico(new Date('2026-07-01T07:00:00Z'))).toBe('2026-07-01');
  });
});

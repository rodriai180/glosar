import { medidas } from './imagen';

describe('medidas de la foto', () => {
  it('deja el lado mayor en 1600 px, sin agrandar las chicas', () => {
    expect(medidas(4000, 3000)).toEqual({ ancho: 1600, alto: 1200 });
    expect(medidas(3000, 4000)).toEqual({ ancho: 1200, alto: 1600 });
    expect(medidas(800, 600)).toEqual({ ancho: 800, alto: 600 });
  });
});

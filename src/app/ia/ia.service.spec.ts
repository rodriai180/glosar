import { TestBed } from '@angular/core/testing';
import { IaService, MODELO_IA } from './ia.service';

describe('IaService', () => {
  it('manda la pregunta al modelo y devuelve el texto de la respuesta', async () => {
    const generateContent = vi.fn().mockResolvedValue({ response: { text: () => '4' } });
    TestBed.configureTestingModule({ providers: [{ provide: MODELO_IA, useValue: { generateContent } }] });

    const respuesta = await TestBed.inject(IaService).preguntar('2+2');

    expect(generateContent).toHaveBeenCalledWith('2+2');
    expect(respuesta).toBe('4');
  });
});

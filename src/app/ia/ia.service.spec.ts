import { TestBed } from '@angular/core/testing';
import { AIError } from '@angular/fire/ai';
import { of } from 'rxjs';
import { ErrorIa, IaService, INSTRUCCION_ESTUDIO, INSTRUCCION_TRANSCRIBIR, MENSAJE_AGOTADO, MENSAJE_ERROR, MENSAJE_POR_MINUTO, MODELO_IA } from './ia.service';
import { Seudonimos, SeudonimosDeVarios, seudonimosDe } from '../shared/seudonimos';
import { PLANTILLAS_DE_TIPO } from '../plantillas/tipos';
import { LIMITE_DIARIO } from './uso-ia';
import { UsoIaService } from './uso-ia.service';

describe('IaService', () => {
  const generateContent = vi.fn();
  const registrar = vi.fn();
  const sin = new Seudonimos();
  const ana = seudonimosDe({ nombre: 'Ana Pérez', documento: '1.234.567-8', telefono: null, email: null, direccion: null });

  function crear(llamadasHoy: number) {
    TestBed.configureTestingModule({
      providers: [
        { provide: MODELO_IA, useValue: { generateContent } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(llamadasHoy), registrar } },
      ],
    });
    return TestBed.inject(IaService);
  }

  const error429 = (quotaId: string) =>
    new AIError('fetch-error', '[429 ] Resource exhausted', {
      status: 429,
      errorDetails: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] } as never],
    });

  beforeEach(() => {
    generateContent.mockReset().mockResolvedValue({ response: { text: () => '4' } });
    registrar.mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('manda la pregunta al modelo, cuenta la llamada y devuelve el texto', async () => {
    const respuesta = await crear(3).preguntar('2+2', sin);
    expect(generateContent).toHaveBeenCalledWith('2+2');
    expect(registrar).toHaveBeenCalledOnce();
    expect(respuesta).toBe('4');
  });

  it('transcribe el audio en línea, con el tipo sin parámetros, pide JSON y cuenta la llamada', async () => {
    generateContent.mockResolvedValue({ response: { text: () => '{"texto":" Dolor lumbar ","cerrar":false}' } });
    const audio = new Blob(['hola'], { type: 'audio/webm;codecs=opus' });

    expect(await crear(3).transcribir(audio)).toEqual({ texto: 'Dolor lumbar', cerrar: false, secciones: [], pendientes: [] });
    const pedido = generateContent.mock.calls[0][0];
    expect(pedido.contents[0].parts).toEqual([
      { type: 'text', text: INSTRUCCION_TRANSCRIBIR },
      { type: 'inlineData', inlineData: { data: btoa('hola'), mimeType: 'audio/webm' } },
    ]);
    expect(pedido.generationConfig.responseMimeType).toBe('application/json');
    expect(registrar).toHaveBeenCalledOnce();
  });

  it('la orden de cierre llega en la misma respuesta de la transcripción', async () => {
    generateContent.mockResolvedValue({ response: { text: () => '{"texto":"","cerrar":true}' } });
    expect(await crear(3).transcribir(new Blob(['x'], { type: 'audio/mp4' }))).toEqual({ texto: '', cerrar: true, secciones: [], pendientes: [] });
    expect(generateContent).toHaveBeenCalledOnce();
  });

  it('en una consulta, la misma llamada de la transcripción marca las secciones cubiertas y saca los pendientes', async () => {
    const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'].secciones;
    generateContent.mockResolvedValue({
      response: { text: () => '{"texto":"Se cayó dos veces este mes. La próxima le pregunto por la vista.","cerrar":false,"secciones":[3,3,99],"pendientes":[" Preguntar por la vista ",""]}' },
    });
    const nota = await crear(3).transcribir(new Blob(['x'], { type: 'audio/webm' }), vgi);
    expect(nota.secciones).toEqual(['Valoración funcional']);
    expect(nota.pendientes).toEqual(['Preguntar por la vista']);
    expect(generateContent).toHaveBeenCalledOnce();
    expect(registrar).toHaveBeenCalledOnce();
    const pedido = generateContent.mock.calls[0][0];
    expect(pedido.contents[0].parts[0].text).toContain('3: Valoración funcional');
    expect(Object.keys(pedido.generationConfig.responseSchema.properties)).toEqual(['texto', 'cerrar', 'secciones', 'pendientes']);
  });

  it('en vivo, los faltantes salen del texto de los tramos, seudonimizado, con los títulos de la plantilla', async () => {
    const vgi = PLANTILLAS_DE_TIPO['Geriatría (VGI)'].secciones;
    generateContent.mockResolvedValue({ response: { text: () => '{"secciones":[3,1,3],"pendientes":["Preguntar a [PACIENTE] por la vista"]}' } });
    const faltantes = await crear(3).faltantes('Ana Pérez se cayó dos veces', vgi, ana);
    expect(faltantes).toEqual({ secciones: ['Valoración funcional', 'Motivo de consulta'], pendientes: ['Preguntar a Ana Pérez por la vista'] });
    const texto = generateContent.mock.calls[0][0].contents[0].parts[0].text;
    expect(texto).toContain('[PACIENTE] se cayó dos veces');
    expect(texto).not.toContain('Ana');
  });

  it('lee un estudio: manda el archivo en línea con su tipo, pide JSON y no interpreta', async () => {
    generateContent.mockResolvedValue({ response: { text: () => '{"titulo":"Hemograma","fecha":"2026-12-10","resultados":[{"estudio":"Hemoglobina","valor":"13,2","unidad":"g/dL"}]}' } });
    const lectura = await crear(3).leerEstudio(new Blob(['foto'], { type: 'image/jpeg' }));
    expect(lectura).toEqual({ titulo: 'Hemograma', fecha: '2026-12-10', resultados: [{ estudio: 'Hemoglobina', valor: '13,2', unidad: 'g/dL' }] });
    const pedido = generateContent.mock.calls[0][0];
    expect(pedido.contents[0].parts).toEqual([
      { type: 'text', text: INSTRUCCION_ESTUDIO },
      { type: 'inlineData', inlineData: { data: btoa('foto'), mimeType: 'image/jpeg' } },
    ]);
    expect(INSTRUCCION_ESTUDIO).toContain('no interpretes');
    expect(registrar).toHaveBeenCalledOnce();
  });

  it('la pregunta sale sin el nombre ni el documento, y la respuesta vuelve con el dato real', async () => {
    generateContent.mockResolvedValue({ response: { text: () => '[PACIENTE] es alérgica a la penicilina.' } });
    const respuesta = await crear(3).preguntar('¿A qué es alérgica Ana Pérez (CI 12345678)?', ana);
    expect(generateContent).toHaveBeenCalledWith('¿A qué es alérgica [PACIENTE] (CI [DOCUMENTO])?');
    expect(respuesta).toBe('Ana Pérez es alérgica a la penicilina.');
  });

  it('la transcripción pide [NOMBRE] en lugar de los nombres de personas', () => {
    expect(INSTRUCCION_TRANSCRIBIR).toContain('[NOMBRE]');
  });

  it('en una conversación con funciones seudonimiza los turnos de la médica y las respuestas, y devuelve los argumentos con los datos reales', async () => {
    const varios = new SeudonimosDeVarios().agregar([{ nombre: 'María López', documento: '1.234.567-8', telefono: null, email: null, direccion: null }]);
    const turnoModelo = { role: 'model', parts: [{ type: 'text', text: 'Busco a [NOMBRE_1]' }] };
    generateContent.mockResolvedValue({
      response: {
        functionCalls: () => [{ name: 'buscar_paciente', args: { texto: '[NOMBRE_1]' } }],
        candidates: [{ content: turnoModelo }],
        text: () => '',
      },
    });
    const respuesta = await crear(3).conversar(
      {
        contents: [
          { role: 'user', parts: [{ type: 'text', text: 'agendame a María' }] },
          turnoModelo as never,
          { role: 'user', parts: [{ type: 'functionResponse', functionResponse: { name: 'buscar_paciente', response: { pacientes: [{ id: 'p1', nombre: 'María López', documento: '1.234.567-8' }] } } }] },
        ],
      },
      varios,
    );
    const enviado = JSON.stringify(generateContent.mock.calls[0][0]);
    expect(enviado).not.toMatch(/María|López|1\.234\.567-8/);
    expect(enviado).toContain('agendame a [NOMBRE_1]');
    expect(enviado).toContain('"nombre":"[NOMBRE_1] [NOMBRE_2]","documento":"[DOCUMENTO_1]"');
    expect(respuesta.funciones).toEqual([{ name: 'buscar_paciente', args: { texto: 'María' } }]);
    expect(respuesta.contenido).toBe(turnoModelo);
  });

  it('con el límite alcanzado no llama a la IA y avisa que se agotó', async () => {
    await expect(crear(LIMITE_DIARIO).preguntar('2+2', sin)).rejects.toThrow(new ErrorIa(MENSAJE_AGOTADO));
    expect(generateContent).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('la cuota diaria de Gemini agotada da el mismo mensaje', async () => {
    generateContent.mockRejectedValue(error429('GenerateRequestsPerDayPerProjectPerModel-FreeTier'));
    await expect(crear(10).preguntar('2+2', sin)).rejects.toThrow(MENSAJE_AGOTADO);
  });

  it('la cuota por minuto de Gemini pide esperar un minuto', async () => {
    generateContent.mockRejectedValue(error429('GenerateRequestsPerMinutePerProjectPerModel-FreeTier'));
    await expect(crear(10).preguntar('2+2', sin)).rejects.toThrow(MENSAJE_POR_MINUTO);
  });

  it('cualquier otro error muestra un mensaje simple, no el técnico', async () => {
    generateContent.mockRejectedValue(new AIError('fetch-error', '[401 ] Firebase App Check token is invalid.'));
    await expect(crear(10).preguntar('2+2', sin)).rejects.toThrow(MENSAJE_ERROR);
  });
});

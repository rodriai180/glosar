import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Timestamp } from 'firebase/firestore';
import { of } from 'rxjs';
import { CitasService } from '../calendario/citas.service';
import { ClaveService } from '../cifrado/clave.service';
import { ErrorIa, IaService } from '../ia/ia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { AsistenteService, FUNCIONES, instruccion } from './asistente.service';

// Simula las respuestas de Gemini: un turno pidiendo funciones o uno con texto
const pide = (...funciones: { name: string; args: object }[]) => ({
  contenido: { role: 'model', parts: funciones.map((f) => ({ type: 'functionCall', functionCall: f, thoughtSignature: 'firma' })) },
  funciones,
  texto: '',
});
const responde = (texto: string) => ({ contenido: { role: 'model', parts: [{ type: 'text', text: texto }] }, funciones: [], texto });

describe('AsistenteService', () => {
  const pacientes = [
    { id: 'pm', nombre: 'María López', documento: '1.234.567-8' },
    { id: 'pj', nombre: 'Juan Pérez', documento: '4.567.890-1' },
    { id: 'pj2', nombre: 'Juan Gómez', documento: '2.222.222-2' },
  ];
  const ia = { conversar: vi.fn() };
  const citas = { crear: vi.fn(), citas: vi.fn() };
  const clave = signal<object | null>({});
  let asistente: AsistenteService;
  // Respuestas simuladas de la IA, en orden, y lo que recibió en cada llamada (el historial se comparte, así que se copia)
  let respuestas: unknown[] = [];
  const pedidos: { contents: { role: string; parts: { type: string; functionResponse?: { name: string; response: object } }[] }[] }[] = [];
  const ultimaRespuestaDeFuncion = (n: number) => pedidos[n].contents.at(-1)!.parts.map((p) => p.functionResponse);

  beforeEach(() => {
    pedidos.length = 0;
    clave.set({});
    ia.conversar.mockReset().mockImplementation(async (pedido) => {
      pedidos.push(structuredClone({ contents: pedido.contents }));
      return respuestas.shift();
    });
    citas.crear.mockReset().mockResolvedValue('c1');
    citas.citas.mockReset().mockReturnValue(of([{ pacienteId: 'pm', inicio: Timestamp.fromDate(new Date(2026, 11, 18, 10)) }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: IaService, useValue: ia },
        { provide: ClaveService, useValue: { clave } },
        { provide: CitasService, useValue: citas },
        { provide: PacientesService, useValue: { pacientes: () => of(pacientes) } },
      ],
    });
    asistente = TestBed.inject(AsistenteService);
  });

  it('"agendame a María el martes a las 10": busca a la paciente y agenda la cita', async () => {
    respuestas = [
      pide({ name: 'buscar_paciente', args: { texto: 'María' } }),
      pide({ name: 'crear_cita', args: { paciente_id: 'pm', inicio: '2026-12-22T10:00' } }),
      responde('Listo, agendé a **María López** el martes 22/12 a las 10:00.'),
    ];
    const destino = await asistente.enviar('agendame a María el martes a las 10');

    expect(ultimaRespuestaDeFuncion(1)).toEqual([
      { id: undefined, name: 'buscar_paciente', response: { pacientes: [{ id: 'pm', nombre: 'María López', documento: '1.234.567-8' }] } },
    ]);
    expect(citas.crear).toHaveBeenCalledExactlyOnceWith({ pacienteId: 'pm', inicio: new Date(2026, 11, 22, 10), duracionMinutos: 30 });
    expect(ultimaRespuestaDeFuncion(2)[0]!.response).toEqual({ agendada: true, paciente: 'María López', inicio: '2026-12-22T10:00' });
    expect(destino).toBeNull();
    expect(asistente.mensajes().map((m) => [m.autor, m.texto])).toEqual([
      ['medica', 'agendame a María el martes a las 10'],
      ['ia', 'Listo, agendé a María López el martes 22/12 a las 10:00.'],
    ]);
  });

  it('manda de vuelta el turno del modelo tal cual, con su firma, y las funciones disponibles', async () => {
    respuestas = [pide({ name: 'buscar_paciente', args: { texto: 'María' } }), responde('Encontré a María López.')];
    await asistente.enviar('buscá a María');
    const segundo = ia.conversar.mock.calls[1][0];
    expect(pedidos[1].contents[1]).toEqual({ role: 'model', parts: [{ type: 'functionCall', functionCall: { name: 'buscar_paciente', args: { texto: 'María' } }, thoughtSignature: 'firma' }] });
    expect(pedidos[1].contents[2]).toMatchObject({ role: 'user', parts: [{ type: 'functionResponse' }] });
    expect(segundo.tools).toEqual([{ functionDeclarations: FUNCIONES }]);
    expect(FUNCIONES.map((f) => f.name)).toEqual(['buscar_paciente', 'crear_cita', 'abrir_consulta_nueva', 'citas_del_dia']);
  });

  it('"abrí una consulta nueva para Juan Pérez": lleva al formulario de consulta nueva', async () => {
    respuestas = [
      pide({ name: 'buscar_paciente', args: { texto: 'Juan Pérez' } }),
      pide({ name: 'abrir_consulta_nueva', args: { paciente_id: 'pj', motivo: 'Control de presión' } }),
      responde('Te abrí la consulta nueva de Juan Pérez.'),
    ];
    const destino = await asistente.enviar('abrí una consulta nueva para Juan Pérez por control de presión');
    expect(destino).toEqual({ ruta: ['/pacientes', 'pj', 'consultas', 'nueva'], queryParams: { motivo: 'Control de presión' } });
  });

  it('"¿a quién veo hoy?": lista las citas del día', async () => {
    respuestas = [pide({ name: 'citas_del_dia', args: { fecha: '2026-12-18' } }), responde('Hoy ves a María López a las 10:00.')];
    await asistente.enviar('¿a quién veo hoy?');
    expect(citas.citas).toHaveBeenCalledWith(new Date(2026, 11, 18), new Date(2026, 11, 19));
    expect(ultimaRespuestaDeFuncion(1)[0]!.response).toEqual({ citas: [{ hora: '10:00', paciente: 'María López' }] });
  });

  it('con un paciente ambiguo, la búsqueda devuelve a todos y la IA pregunta sin actuar', async () => {
    respuestas = [pide({ name: 'buscar_paciente', args: { texto: 'Juan' } }), responde('Tengo dos pacientes Juan: Juan Pérez y Juan Gómez. ¿Cuál?')];
    await asistente.enviar('agendame a Juan mañana a las 9');
    expect((ultimaRespuestaDeFuncion(1)[0]!.response as { pacientes: unknown[] }).pacientes).toHaveLength(2);
    expect(citas.crear).not.toHaveBeenCalled();
    expect(asistente.mensajes().at(-1)!.texto).toContain('¿Cuál?');
    expect(instruccion(new Date())).toContain('aparece más de uno y no está claro cuál, preguntale a la médica y no hagas nada más');
  });

  it('nunca agenda para un paciente que no existe', async () => {
    respuestas = [pide({ name: 'crear_cita', args: { paciente_id: 'inventado', inicio: '2026-12-22T10:00' } }), responde('No encontré a ese paciente.')];
    await asistente.enviar('agendame a Pedro el martes');
    expect(citas.crear).not.toHaveBeenCalled();
    expect(ultimaRespuestaDeFuncion(1)[0]!.response).toEqual({ error: 'No hay un paciente con ese id. Buscalo con buscar_paciente.' });
  });

  it('la instrucción le da a la IA el día y la hora para calcular las fechas', () => {
    expect(instruccion(new Date(2026, 11, 18, 13, 50))).toContain('Hoy es viernes 2026-12-18 y son las 13:50, hora local.');
  });

  it('si la IA falla, el historial vuelve a como estaba y el siguiente mensaje funciona', async () => {
    respuestas = [pide({ name: 'buscar_paciente', args: { texto: 'María' } })];
    ia.conversar.mockImplementationOnce(async (pedido) => {
      pedidos.push(structuredClone({ contents: pedido.contents }));
      return respuestas.shift();
    });
    ia.conversar.mockRejectedValueOnce(new ErrorIa('Hubo demasiados pedidos seguidos a la IA.'));
    await expect(asistente.enviar('buscá a María')).rejects.toThrow('demasiados pedidos');

    respuestas = [responde('Hola.')];
    await asistente.enviar('hola');
    expect(pedidos.at(-1)!.contents.map((c) => c.role)).toEqual(['user']);
  });

  it('la conversación se olvida al salir o bloquearse: quien entra después no la ve ni la manda a la IA', async () => {
    respuestas = [responde('Hoy ves a María López a las 10:00.')];
    await asistente.enviar('¿a quién veo hoy?');
    clave.set(null);
    TestBed.tick();
    expect(asistente.mensajes()).toEqual([]);
    clave.set({});
    TestBed.tick();
    respuestas = [responde('Hola.')];
    await asistente.enviar('hola');
    expect(pedidos.at(-1)!.contents).toHaveLength(1);
    expect(asistente.mensajes().map((m) => m.texto)).toEqual(['hola', 'Hola.']);
  });

  it('una respuesta que llega después de bloquearse no aparece ni ejecuta nada, tampoco si ya entró otra médica', async () => {
    for (const despues of [null, {}]) {
      clave.set({});
      let llegar!: (respuesta: unknown) => void;
      ia.conversar.mockImplementationOnce(() => new Promise((resolve) => (llegar = resolve)));
      const pedido = asistente.enviar('agendame a María el martes a las 10');
      await vi.waitFor(() => expect(llegar).toBeDefined());
      clave.set(null);
      TestBed.tick();
      clave.set(despues);
      TestBed.tick();
      llegar(pide({ name: 'crear_cita', args: { paciente_id: 'pm', inicio: '2026-12-22T10:00' } }));
      expect(await pedido).toBeNull();
      expect(citas.crear).not.toHaveBeenCalled();
      expect(asistente.mensajes()).toEqual([]);
    }
  });

  it('corta si la IA pide funciones sin parar', async () => {
    respuestas = Array.from({ length: 10 }, () => pide({ name: 'buscar_paciente', args: { texto: 'María' } }));
    await expect(asistente.enviar('buscá a María')).rejects.toThrow('no pudo completar el pedido');
    expect(ia.conversar).toHaveBeenCalledTimes(5);
  });
});

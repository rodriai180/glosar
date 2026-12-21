import { TestBed } from '@angular/core/testing';
import { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { firstValueFrom, of } from 'rxjs';
import { AsistenteService } from '../asistente/asistente.service';
import { GoogleCalendarService } from '../calendario/google-calendar.service';
import { ConsultasService } from '../consultas/consultas.service';
import { pedidoDeInforme } from '../consultas/informe';
import { esquemaDeInforme, informeDesdeRespuesta } from '../consultas/secciones';
import { pedidoDePregunta, pedidoDeResumen } from '../pacientes/historia';
import { HistoriaService } from '../pacientes/historia.service';
import { PacientesService } from '../pacientes/pacientes.service';
import { borrarCuentas, emuladores, entornoDePrueba, habilitar, hasta, nuevaConsulta } from '../testing/emuladores';
import { IaService, MODELO_IA } from './ia.service';
import { UsoIaService } from './uso-ia.service';

const { auth, providers, iniciarSesion } = emuladores('seudonimizacion-emu');

// Recorrido completo (parte 23): dictar, escribir, informe, resumen, pregunta y asistente, con la IA simulada.
// Se inspecciona cada pedido a la IA y lo que queda guardado en Firestore
describe('Seudonimización contra los emuladores', () => {
  let env: RulesTestEnvironment;
  const generateContent = vi.fn();
  const texto = (t: string) => ({ response: { text: () => t, functionCalls: () => undefined, candidates: [{ content: { role: 'model', parts: [{ type: 'text', text: t }] } }] } });
  const IDENTIFICADORES = /José|Rodríguez|Rodriguez|12\.?345\.?678|099 ?123 ?456|jose\.r@/i;

  beforeAll(async () => {
    env = await entornoDePrueba();
  });

  beforeEach(async () => {
    await habilitar(env, 'medica@glosar.test');
    generateContent.mockReset();
    TestBed.configureTestingModule({
      providers: [
        providers,
        { provide: MODELO_IA, useValue: { generateContent } },
        { provide: UsoIaService, useValue: { llamadasHoy: () => of(0), registrar: async () => undefined } },
        { provide: GoogleCalendarService, useValue: { conectado: () => false } },
      ],
    });
    await iniciarSesion('medica@glosar.test');
  });

  afterEach(async () => {
    await auth.signOut();
    await env.clearFirestore();
    await borrarCuentas();
  });

  afterAll(() => env.cleanup());

  it('ninguna llamada a la IA lleva el nombre ni el documento; se guarda con marcadores y se muestra con los datos reales', async () => {
    const pacientes = TestBed.inject(PacientesService);
    const consultas = TestBed.inject(ConsultasService);
    const ia = TestBed.inject(IaService);
    const pacienteId = await pacientes.crear({
      nombre: 'José María Rodríguez',
      documento: '12.345.678-9',
      fechaNacimiento: '1944-05-10',
      telefono: '099 123 456',
      email: 'jose.r@ejemplo.test',
      direccion: 'Av. Italia 2345',
    });
    const seudonimos = await firstValueFrom(pacientes.seudonimos(pacienteId));

    // Chat general, consulta y notas escritas con los datos del paciente
    await pacientes.enviarMensaje(pacienteId, 'José es alérgico a la penicilina. CI 12345678-9, tel 099123456.');
    const consultaId = await consultas.crear(pacienteId, nuevaConsulta(new Date(2026, 11, 21, 10), 'Control de Rodríguez'));
    await consultas.enviarMensaje(pacienteId, consultaId, 'Rodríguez refiere dos caídas en el mes.', false);

    // Nota de voz: la IA escribió el nombre igual; se guarda seudonimizado
    generateContent.mockResolvedValueOnce(texto('{"texto":"José refiere mareos al levantarse.","cerrar":false}'));
    const nota = await ia.transcribir(new Blob(['audio'], { type: 'audio/webm' }));
    await consultas.enviarMensaje(pacienteId, consultaId, nota.texto, false, 'voz');

    // Informe: la respuesta vuelve con el nombre real para revisarla, y al confirmar se guarda con el marcador
    const consulta = await hasta(consultas.consulta(pacienteId, consultaId), (c) => !!c);
    const notas = await hasta(consultas.mensajes(pacienteId, consultaId), (l) => l.length === 2 && l.every((m) => m.creado));
    const { secciones } = consulta!.plantilla!;
    generateContent.mockResolvedValueOnce(texto('{"s1":{"c0":"Control de [PACIENTE]."},"s3":{"c0":"Caídas y mareos."}}'));
    const respuesta = await ia.extraer<Record<string, unknown>>(pedidoDeInforme(consulta!, notas, secciones), esquemaDeInforme(secciones), seudonimos);
    const informe = informeDesdeRespuesta(secciones, respuesta);
    expect(informe[1].campos[0].valor).toBe('Control de José María Rodríguez.');
    await consultas.cerrar(pacienteId, consultaId, { secciones: informe, plantillaId: consulta!.plantilla!.id, plantillaNombre: consulta!.plantilla!.nombre });

    // Resumen y pregunta sobre la historia
    const historia = await TestBed.inject(HistoriaService).historia(pacienteId);
    generateContent.mockResolvedValueOnce(texto('[PACIENTE], 82 años, alérgico a la penicilina.'));
    expect(await ia.preguntar(pedidoDeResumen(historia), seudonimos)).toContain('José María Rodríguez, 82 años');
    generateContent.mockResolvedValueOnce(texto('No hay información sobre eso en la historia.'));
    await ia.preguntar(pedidoDePregunta(historia, '¿José María toma algo para la presión?'), seudonimos);

    // Asistente: busca al paciente por el nombre y responde con marcadores
    generateContent
      .mockResolvedValueOnce({
        response: {
          functionCalls: () => [{ name: 'buscar_paciente', args: { texto: '[NOMBRE_1]' } }],
          candidates: [{ content: { role: 'model', parts: [{ type: 'functionCall', functionCall: { name: 'buscar_paciente', args: { texto: '[NOMBRE_1]' } } }] } }],
          text: () => '',
        },
      })
      .mockResolvedValueOnce(texto('Encontré a [NOMBRE_1] [NOMBRE_2] [NOMBRE_3].'));
    const asistente = TestBed.inject(AsistenteService);
    await asistente.enviar('buscá a José');
    expect(asistente.mensajes().at(-1)!.texto).toBe('Encontré a José María Rodríguez.');

    // Cada pedido a la IA, completo
    expect(generateContent).toHaveBeenCalledTimes(6);
    for (const [pedido] of generateContent.mock.calls) expect(JSON.stringify(pedido)).not.toMatch(IDENTIFICADORES);
    expect(JSON.stringify(generateContent.mock.calls[1][0])).toContain('[PACIENTE_3] refiere dos caídas');
    expect(JSON.stringify(generateContent.mock.calls[4][0])).toContain('buscá a [NOMBRE_1]');

    // Lo guardado en Firestore
    const guardado: unknown[] = [];
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      guardado.push((await getDoc(doc(db, 'pacientes', pacienteId, 'consultas', consultaId))).data());
      for (const ruta of [['pacientes', pacienteId, 'mensajes'], ['pacientes', pacienteId, 'consultas', consultaId, 'mensajes']] as const) {
        guardado.push(...(await getDocs(collection(db, ruta[0], ...ruta.slice(1)))).docs.map((d) => d.data()));
      }
    });
    const enFirestore = JSON.stringify(guardado);
    expect(enFirestore).not.toMatch(IDENTIFICADORES);
    for (const esperado of ['[PACIENTE_1] es alérgico', 'CI [DOCUMENTO], tel [TELEFONO]', 'Control de [PACIENTE_3]', '[PACIENTE_1] refiere mareos', 'Control de [PACIENTE].']) {
      expect(enFirestore).toContain(esperado);
    }

    // En pantalla, los datos reales
    const mensajes = await firstValueFrom(pacientes.mensajes(pacienteId));
    expect(mensajes[0].texto).toBe('José es alérgico a la penicilina. CI 12.345.678-9, tel 099 123 456.');
    const cerrada = await hasta(consultas.consulta(pacienteId, consultaId), (c) => c?.estado === 'cerrada');
    expect(cerrada!.motivo).toBe('Control de Rodríguez');
    expect(cerrada!.informe!.secciones![1].campos[0].valor).toBe('Control de José María Rodríguez.');
  });
});

import { Timestamp } from 'firebase/firestore';
import { Consulta, MensajeConsulta } from '../shared/modelo';
import { esPregunta, historiaDelPaciente, pedidoDePregunta, pedidoDeResumen, pideResumen, sinMarkdown } from './historia';

describe('historia del paciente', () => {
  const momento = (dia: number, mes = 11) => Timestamp.fromDate(new Date(2026, mes, dia, 10, 0));
  const paciente = { nombre: 'Ana Pérez', documento: '1.234.567-8', fechaNacimiento: '1980-03-05' };
  const consulta = (dia: number, motivo: string, informe: string | null): Consulta => ({
    fecha: momento(dia),
    tipo: 'Control',
    motivo,
    estado: informe ? 'cerrada' : 'abierta',
    cerrada: informe ? momento(dia) : null,
    informe: informe ? { texto: informe, plantillaId: null, plantillaNombre: 'Plantilla por defecto', confirmado: momento(dia) } : null,
    creado: momento(dia),
  });
  const nota = (texto: string, posterior = false, dia = 18): MensajeConsulta => ({ autor: 'medica', origen: 'texto', texto, posterior, creado: momento(dia) });

  it('incluye los datos del paciente y cada consulta con su fecha: informe si está cerrada, notas si está abierta', () => {
    const historia = historiaDelPaciente(paciente, [
      { consulta: consulta(18, 'Dolor lumbar', null), notas: [nota('Dolor de una semana')] },
      { consulta: consulta(2, 'Control de presión', 'PA 130/85. Control en un mes.'), notas: [nota('No se usa: está en el informe'), nota('Mejoró la cefalea', true, 5)] },
    ]);
    expect(historia).toContain('Paciente: Ana Pérez. Documento: 1.234.567-8. Nacimiento: 05/03/1980.');
    expect(historia).toContain('Consulta del 18/12/2026 (Control). Motivo: Dolor lumbar.\nConsulta abierta, sin informe. Notas:\n- Dolor de una semana');
    expect(historia).toContain('Consulta del 02/12/2026 (Control). Motivo: Control de presión.\nInforme:\nPA 130/85. Control en un mes.');
    expect(historia).toContain('Notas posteriores al cierre:\n- (05/12/2026) Mejoró la cefalea');
    expect(historia).not.toContain('No se usa');
    expect(historia.indexOf('18/12/2026')).toBeLessThan(historia.indexOf('02/12/2026'));
  });

  it('incluye los mensajes de la médica del chat general, no las respuestas de la IA', () => {
    const historia = historiaDelPaciente(paciente, [], [
      { autor: 'medica', texto: 'Alérgica a la penicilina', creado: momento(1, 10) },
      { autor: 'ia', texto: 'Resumen anterior de la IA', creado: momento(2, 10) },
    ]);
    expect(historia).toContain('chat general del paciente (notas o preguntas):\n- (01/11/2026) Alérgica a la penicilina');
    expect(historia).not.toContain('Resumen anterior de la IA');
  });

  it('sin consultas lo dice', () => {
    expect(historiaDelPaciente({ ...paciente, fechaNacimiento: null }, [])).toContain('Nacimiento: sin dato.');
    expect(historiaDelPaciente(paciente, [])).toContain('(sin consultas)');
  });

  it('el pedido de resumen lleva la historia completa y pide texto plano', () => {
    const pedido = pedidoDeResumen('HISTORIA');
    expect(pedido).toContain('HISTORIA');
    expect(pedido).toContain('sin markdown');
  });

  it('reconoce los pedidos de resumen', () => {
    for (const texto of ['resumime este paciente', 'Resumí la historia', 'Hacé un RESUMEN', 'resúmeme al paciente']) expect(pideResumen(texto)).toBe(true);
    for (const texto of ['Alérgica a la penicilina', '¿cuándo fue la última consulta?']) expect(pideResumen(texto)).toBe(false);
  });

  it('reconoce las preguntas y deja pasar las notas', () => {
    for (const texto of ['¿cuándo fue la última consulta?', 'cuando fue la ultima consulta', 'Qué presión tenía en noviembre', 'tiene alergias?', 'Por qué vino la primera vez'])
      expect(esPregunta(texto)).toBe(true);
    for (const texto of ['Alérgica a la penicilina', 'Tiene alergia a la penicilina', 'Control en un mes', 'Cuadro gripal resuelto']) expect(esPregunta(texto)).toBe(false);
  });

  it('el pedido de pregunta lleva la pregunta y la historia con fechas, y pide decir cuando no hay datos', () => {
    const historia = historiaDelPaciente(paciente, [{ consulta: consulta(2, 'Control de presión', 'PA 130/85.'), notas: [] }]);
    const pedido = pedidoDePregunta(historia, '¿Cuándo fue la última consulta?');
    expect(pedido).toContain('Pregunta: ¿Cuándo fue la última consulta?');
    expect(pedido).toContain('Consulta del 02/12/2026');
    expect(pedido).toContain('no hay información sobre eso');
  });

  it('saca el markdown de la respuesta', () => {
    expect(sinMarkdown('## Resumen\n**Ana Pérez**, 46 años.\n* Control el `02/12`\n- Dolor lumbar')).toBe('Resumen\nAna Pérez, 46 años.\n- Control el 02/12\n- Dolor lumbar');
  });
});

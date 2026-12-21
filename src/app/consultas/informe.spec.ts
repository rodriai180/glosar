import { Timestamp } from 'firebase/firestore';
import { MensajeConsulta, Seccion } from '../shared/modelo';
import { pedidoDeInforme } from './informe';

describe('pedidoDeInforme', () => {
  const consulta = { fecha: Timestamp.fromDate(new Date(2026, 11, 18, 10, 30)), tipo: 'Control' as const, motivo: 'Dolor lumbar' };
  const secciones: Seccion[] = [
    { titulo: 'Motivo', instruccion: 'Por qué consulta', campos: [] },
    { titulo: 'Indicaciones', instruccion: 'Qué se indica', campos: [] },
  ];
  const mensaje = (texto: string, minuto: number, posterior = false): MensajeConsulta => ({
    autor: 'medica',
    origen: 'voz',
    texto,
    posterior,
    creado: Timestamp.fromDate(new Date(2026, 11, 18, 10, minuto)),
  });

  it('pide las secciones de la plantilla con los datos y las notas de la consulta, en orden', () => {
    const pedido = pedidoDeInforme(consulta, [mensaje('Dolor desde hace tres días', 31), mensaje('Sin fiebre', 35)], secciones);
    expect(pedido).toContain('s0: Motivo. Buscá: Por qué consulta.\n  c0 (Motivo): texto.\ns1: Indicaciones.');
    expect(pedido).toContain('Consulta: Control del 18/12/2026 10:30. Motivo: Dolor lumbar.');
    expect(pedido).toContain('- (10:31) Dolor desde hace tres días\n- (10:35) Sin fiebre');
    expect(pedido).toContain('No agregues diagnósticos');
    expect(pedido).toContain('otros: lo que dijo la médica que no entra en ninguna sección');
  });

  it('no usa las notas posteriores al cierre', () => {
    expect(pedidoDeInforme(consulta, [mensaje('Llamó después', 50, true)], secciones)).toContain('(sin notas)');
  });
});

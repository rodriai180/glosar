import { Timestamp } from 'firebase/firestore';
import { bundleFhir, DatosFhir } from './fhir';

describe('bundleFhir', () => {
  const ts = (fecha: string) => Timestamp.fromDate(new Date(fecha));
  let n = 0;
  const uuid = () => `id-${++n}`;
  const datos: DatosFhir = {
    paciente: { nombre: 'Martín Gómez', documento: '3.987.654-1', fechaNacimiento: '1950-03-02', telefono: '099 123 456', email: null, direccion: null },
    consultas: [
      {
        id: 'c1',
        fecha: ts('2025-01-14T10:00:00'),
        tipo: 'Otra',
        motivo: 'Dolor lumbar <tras mudanza>',
        estado: 'cerrada',
        cerrada: ts('2025-01-14T10:30:00'),
        informe: { texto: 'Sin irradiación.\nReposo.', plantillaId: null, plantillaNombre: 'Importado', confirmado: ts('2025-01-14T10:30:00') },
        creado: ts('2025-01-14T10:00:00'),
      },
      { id: 'c2', fecha: ts('2026-12-21T09:00:00'), tipo: 'Control', motivo: 'Control', estado: 'abierta', cerrada: null, informe: null, creado: ts('2026-12-21T09:00:00') },
    ],
    medicacion: [
      { id: 'm1', tipo: 'inicio', farmaco: 'Enalapril', dosis: '10 mg/día', farmacoAnterior: null, dosisAnterior: null, fecha: '2025-01-14', motivo: null, consultaId: 'c1', creado: ts('2025-01-14T10:30:00'), anulado: false },
      { id: 'm2', tipo: 'inicio', farmaco: 'Ibuprofeno', dosis: null, farmacoAnterior: null, dosisAnterior: null, fecha: '2025-01-14', motivo: 'dolor', consultaId: 'c1', creado: ts('2025-01-14T10:30:00'), anulado: false },
      { id: 'm3', tipo: 'suspension', farmaco: 'Ibuprofeno', dosis: null, farmacoAnterior: null, dosisAnterior: null, fecha: '2025-02-01', motivo: null, consultaId: 'c1', creado: ts('2025-01-14T10:30:00'), anulado: false },
      { id: 'm4', tipo: 'inicio', farmaco: 'Error', dosis: null, farmacoAnterior: null, dosisAnterior: null, fecha: '2025-01-14', motivo: null, consultaId: 'c1', creado: ts('2025-01-14T10:30:00'), anulado: true },
    ],
    paraclinica: [
      { id: 'r1', tipo: 'resultado', estudio: 'HbA1c', valor: 7.2, unidad: '%', fecha: '2025-01-10', consultaId: 'c1', adjuntoId: null, creado: ts('2025-01-14T10:30:00'), anulado: false },
      { id: 'r2', tipo: 'resultado', estudio: 'Orina', valor: 'negativo', unidad: null, fecha: '2025-01-10', consultaId: 'c1', adjuntoId: null, creado: ts('2025-01-14T10:30:00'), anulado: false },
    ],
  };

  beforeEach(() => (n = 0));

  it('es JSON válido con un Encounter por consulta y las referencias al paciente y a la consulta', () => {
    const bundle = JSON.parse(JSON.stringify(bundleFhir(datos, new Date('2026-12-21T12:00:00'), uuid)));
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'collection' });
    const recursos = bundle.entry.map((e: { resource: { resourceType: string } }) => e.resource.resourceType);
    expect(recursos.filter((r: string) => r === 'Encounter')).toHaveLength(2);
    expect(recursos.filter((r: string) => r === 'Composition')).toHaveLength(1);
    expect(recursos.filter((r: string) => r === 'MedicationStatement')).toHaveLength(3);
    expect(recursos.filter((r: string) => r === 'Observation')).toHaveLength(2);
    expect(bundle.entry[0]).toEqual({
      fullUrl: 'urn:uuid:id-1',
      resource: { resourceType: 'Patient', identifier: [{ value: '3.987.654-1' }], name: [{ text: 'Martín Gómez' }], birthDate: '1950-03-02', telecom: [{ system: 'phone', value: '099 123 456' }] },
    });
    const [encuentro, informe] = [bundle.entry[1], bundle.entry[2]];
    expect(encuentro.resource).toMatchObject({ status: 'finished', subject: { reference: 'urn:uuid:id-1' }, reasonCode: [{ text: 'Dolor lumbar <tras mudanza>' }] });
    expect(informe.resource).toMatchObject({ status: 'final', encounter: { reference: encuentro.fullUrl } });
    expect(informe.resource.section[0].text.div).toBe('<div xmlns="http://www.w3.org/1999/xhtml"><p>Sin irradiación.</p><p>Reposo.</p></div>');
    expect(bundle.entry[3].resource.status).toBe('in-progress');
  });

  it('medicación con su estado de hoy y resultados con número o texto, sin los anulados', () => {
    const bundle = bundleFhir(datos, new Date('2026-12-21T12:00:00'), uuid);
    const de = (tipo: string) => bundle.entry.filter((e) => e.resource.resourceType === tipo).map((e) => e.resource);
    expect(de('MedicationStatement').map((m) => [(m['medicationCodeableConcept'] as { text: string }).text, m['status']])).toEqual([
      ['Enalapril', 'active'],
      ['Ibuprofeno', 'completed'],
      ['Ibuprofeno', 'stopped'],
    ]);
    expect(de('Observation').map((o) => o['valueQuantity'] ?? o['valueString'])).toEqual([{ value: 7.2, unit: '%' }, 'negativo']);
  });
});

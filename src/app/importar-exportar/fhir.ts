import { formatDate } from '@angular/common';
import { seccionComoTexto } from '../consultas/secciones';
import { ConAnulado, medicacionAl } from '../evolucion/evolucion';
import { ConId, Consulta, DatosPaciente, MovimientoMedicacion, ResultadoParaclinica } from '../shared/modelo';
import { normalizar } from '../shared/texto';

// Exportación del paciente en HL7 FHIR R4 (parte 30): un Bundle de tipo collection con el Patient, un Encounter
// por consulta, una Composition por informe confirmado, un MedicationStatement por movimiento de medicación
// y una Observation por resultado de paraclínica (sin los anulados). Las referencias van por urn:uuid

type Recurso = { resourceType: string } & Record<string, unknown>;

export interface DatosFhir {
  paciente: DatosPaciente;
  consultas: ConId<Consulta>[];
  medicacion: ConAnulado<MovimientoMedicacion>[];
  paraclinica: ConAnulado<ResultadoParaclinica>[];
}

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Narrativa XHTML: un párrafo por línea
const narrativa = (texto: string) => ({
  status: 'generated',
  div: `<div xmlns="http://www.w3.org/1999/xhtml">${texto
    .split('\n')
    .map((linea) => `<p>${escapar(linea)}</p>`)
    .join('')}</div>`,
});

function pacienteFhir({ nombre, documento, fechaNacimiento, telefono, email, direccion }: DatosPaciente): Recurso {
  const telecom = [telefono && { system: 'phone', value: telefono }, email && { system: 'email', value: email }].filter(Boolean);
  return {
    resourceType: 'Patient',
    identifier: [{ value: documento }],
    name: [{ text: nombre }],
    ...(fechaNacimiento && { birthDate: fechaNacimiento }),
    ...(telecom.length && { telecom }),
    ...(direccion && { address: [{ text: direccion }] }),
  };
}

export function bundleFhir({ paciente, consultas, medicacion, paraclinica }: DatosFhir, exportado: Date, uuid: () => string = () => crypto.randomUUID()) {
  const entradas: { fullUrl: string; resource: Recurso }[] = [];
  const agregar = (resource: Recurso) => {
    const fullUrl = `urn:uuid:${uuid()}`;
    entradas.push({ fullUrl, resource });
    return { reference: fullUrl };
  };
  const subject = agregar(pacienteFhir(paciente));
  const encuentros = new Map<string, { reference: string }>();
  for (const consulta of consultas) {
    const fecha = consulta.fecha.toDate();
    const encounter = agregar({
      resourceType: 'Encounter',
      status: consulta.estado === 'cerrada' ? 'finished' : 'in-progress',
      class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'ambulatory' },
      type: [{ text: consulta.tipoHistoria ? `${consulta.tipo} (${consulta.tipoHistoria})` : consulta.tipo }],
      subject,
      period: { start: fecha.toISOString(), ...(consulta.cerrada && { end: consulta.cerrada.toDate().toISOString() }) },
      reasonCode: [{ text: consulta.motivo }],
    });
    encuentros.set(consulta.id, encounter);
    const informe = consulta.informe;
    if (!informe) continue;
    const secciones = informe.secciones?.map((s) => ({ title: s.titulo, text: seccionComoTexto(s) })) ?? [{ title: 'Informe', text: informe.texto ?? '' }];
    agregar({
      resourceType: 'Composition',
      status: 'final',
      type: { coding: [{ system: 'http://loinc.org', code: '11488-4', display: 'Consult note' }], text: informe.plantillaNombre },
      subject,
      encounter,
      date: informe.confirmado.toDate().toISOString(),
      author: [{ display: 'Médica tratante' }],
      title: `Informe de la consulta del ${formatDate(fecha, 'dd/MM/yyyy', 'en-US')}`,
      section: secciones.map(({ title, text }) => ({ title, text: narrativa(text) })),
    });
  }
  const hoy = formatDate(exportado, 'yyyy-MM-dd', 'en-US');
  const vigentes = new Set(medicacionAl(medicacion, hoy).map((v) => normalizar(v.farmaco)));
  for (const m of medicacion.filter((m) => !m.anulado)) {
    agregar({
      resourceType: 'MedicationStatement',
      // Un inicio o un cambio sigue activo si el fármaco rige hoy; si no, terminó
      status: m.tipo === 'suspension' ? 'stopped' : vigentes.has(normalizar(m.farmaco)) ? 'active' : 'completed',
      medicationCodeableConcept: { text: m.farmaco },
      subject,
      context: encuentros.get(m.consultaId),
      effectiveDateTime: m.fecha,
      ...(m.dosis && { dosage: [{ text: m.dosis }] }),
      ...(m.motivo && { note: [{ text: m.motivo }] }),
    });
  }
  for (const r of paraclinica.filter((r) => !r.anulado)) {
    agregar({
      resourceType: 'Observation',
      status: 'final',
      code: { text: r.estudio },
      subject,
      encounter: encuentros.get(r.consultaId),
      effectiveDateTime: r.fecha,
      ...(typeof r.valor === 'number' ? { valueQuantity: { value: r.valor, ...(r.unidad && { unit: r.unidad }) } } : { valueString: r.valor }),
    });
  }
  return { resourceType: 'Bundle', type: 'collection', timestamp: exportado.toISOString(), entry: entradas };
}

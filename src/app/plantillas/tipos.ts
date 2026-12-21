import { Seccion, TipoHistoria } from '../shared/modelo';

// Plantillas de los tipos de historia (parte 24). Viven en el código, no en Firestore: siempre están y nadie las edita.
// VGI sale de docs/ejemplos/VGI_Anamnesis.md; Seguimiento geriátrico, Medicina interna y Emergencia son provisorias
// hasta recibir las de la médica

export interface PlantillaInforme {
  id: string;
  nombre: string;
  tipoHistoria: TipoHistoria | null;
  secciones: Seccion[];
}

const texto = (nombre: string) => ({ nombre, tipo: 'texto' as const });
const lista = (nombre: string) => ({ nombre, tipo: 'lista' as const });

const VGI: Seccion[] = [
  {
    titulo: 'Ficha patronímica',
    instruccion: 'Edad, procedencia, escolaridad, ocupación (y por qué se jubiló), estado civil, con quién vive, acceso a servicios de salud (emergencia móvil, acompañantes), si viene con su cuidador principal o potencial, diestro o zurdo',
    campos: [],
  },
  { titulo: 'Motivo de consulta', instruccion: 'De quién viene derivado y para qué', campos: [] },
  {
    titulo: 'Biomédico',
    instruccion: 'Antecedentes personales (factores de riesgo cardiovascular, alergias, tóxicos, yuyos, dolor crónico, problemas respiratorios, tiroides), ginecoobstétricos, quirúrgicos y familiares',
    campos: [texto('AP'), texto('AGO'), texto('AQ'), texto('AF')],
  },
  {
    titulo: 'Valoración funcional',
    instruccion: 'Actividades avanzadas (vida social), instrumentales y básicas de la vida diaria, declinación funcional (tiempo e instalación), caídas (cuándo, cómo, dónde, lesiones, temor a caer, factores de riesgo) y estado sensorial (visión, audición)',
    campos: [
      texto('AAVD'),
      { nombre: 'AIVD', tipo: 'escala', escala: 'lawton' },
      { nombre: 'ABVD', tipo: 'escala', escala: 'barthel' },
      texto('Declinación funcional'),
      texto('Caídas'),
      texto('Sensorial'),
    ],
  },
  {
    titulo: 'Valoración mental',
    instruccion: 'Cognitivo (memoria: fallas atencionales, episódica, prospectiva y semántica; orientación; función ejecutiva) y afectivo (síntomas psicoconductuales, depresivos, de ansiedad e insomnio)',
    campos: [texto('Cognitivo'), { nombre: 'Pfeiffer', tipo: 'escala', escala: 'pfeiffer' }, texto('Afectivo'), { nombre: 'Yesavage', tipo: 'escala', escala: 'yesavage' }],
  },
  {
    titulo: 'Valoración social',
    instruccion: 'Estado civil, con quién vive, composición del hogar, cuidador, hijos, de quién depende económicamente, necesidades básicas, vivienda y barrio, médico de cabecera, dónde levanta la medicación, sobrecarga del cuidador, abuso o maltrato',
    campos: [],
  },
  { titulo: 'Examen físico', instruccion: 'General, mamas, valoración de la marcha, get up and go', campos: [] },
];

const SEGUIMIENTO: Seccion[] = [
  { titulo: 'Motivo de consulta', instruccion: 'Por qué viene a este control', campos: [] },
  { titulo: 'Evolución desde el último control', instruccion: 'Cambios, eventos e internaciones desde la consulta anterior', campos: [] },
  { titulo: 'Medicación habitual', instruccion: 'Fármacos que toma, con dosis', campos: [lista('Medicación')] },
  {
    titulo: 'Valoración funcional',
    instruccion: 'Actividades instrumentales y básicas de la vida diaria, caídas',
    campos: [{ nombre: 'AIVD', tipo: 'escala', escala: 'lawton' }, { nombre: 'ABVD', tipo: 'escala', escala: 'barthel' }, texto('Caídas')],
  },
  {
    titulo: 'Valoración mental',
    instruccion: 'Cognitivo y afectivo',
    campos: [texto('Cognitivo'), { nombre: 'Pfeiffer', tipo: 'escala', escala: 'pfeiffer' }, texto('Afectivo'), { nombre: 'Yesavage', tipo: 'escala', escala: 'yesavage' }],
  },
  { titulo: 'Examen físico', instruccion: 'Examen y signos vitales', campos: [] },
  { titulo: 'Plan', instruccion: 'Indicaciones, estudios pedidos y próximo control', campos: [] },
];

// Medicina interna y Emergencia: las mismas secciones hasta tener las de la médica
const GENERAL: Seccion[] = [
  { titulo: 'Antecedentes', instruccion: 'Antecedentes personales, quirúrgicos, familiares, alergias y tóxicos', campos: [] },
  { titulo: 'Motivo de consulta', instruccion: 'Por qué consulta', campos: [] },
  { titulo: 'Medicación habitual', instruccion: 'Fármacos que toma, con dosis', campos: [lista('Medicación')] },
  { titulo: 'Enfermedad actual', instruccion: 'Cómo empezó y cómo evolucionó el cuadro actual', campos: [] },
  { titulo: 'Examen', instruccion: 'Examen físico y signos vitales', campos: [] },
  { titulo: 'Plan', instruccion: 'Indicaciones, estudios pedidos y seguimiento', campos: [] },
];

export const PLANTILLAS_DE_TIPO: Record<TipoHistoria, PlantillaInforme> = {
  'Geriatría (VGI)': { id: 'tipo-vgi', nombre: 'VGI - Historia clínica geriátrica', tipoHistoria: 'Geriatría (VGI)', secciones: VGI },
  'Seguimiento geriátrico': { id: 'tipo-seguimiento', nombre: 'Seguimiento geriátrico (provisoria)', tipoHistoria: 'Seguimiento geriátrico', secciones: SEGUIMIENTO },
  'Medicina interna': { id: 'tipo-medicina-interna', nombre: 'Medicina interna (provisoria)', tipoHistoria: 'Medicina interna', secciones: GENERAL },
  Emergencia: { id: 'tipo-emergencia', nombre: 'Emergencia (provisoria)', tipoHistoria: 'Emergencia', secciones: GENERAL },
};

export const DE_TIPO = Object.values(PLANTILLAS_DE_TIPO);

// Las consultas de la v1 no tienen plantilla: se cierran con la de Medicina interna
export const PLANTILLA_SIN_TIPO = PLANTILLAS_DE_TIPO['Medicina interna'];

import { Schema } from '@angular/fire/ai';
import { INSTRUCCIONES_EVENTOS, PROPIEDADES_EVENTOS } from '../evolucion/eventos';
import { ESCALAS, resultado, respuestasValidas } from '../plantillas/escalas';
import { Campo, Informe, InformeCampo, InformeSeccion, Seccion } from '../shared/modelo';

type InformeGuardado = Pick<Informe, 'texto' | 'secciones'>;

// Informe por secciones (parte 24): la IA completa cada campo de la plantilla en JSON, y el código arma las secciones.
// En la misma respuesta vienen la medicación y la paraclínica (parte 25, evolucion/eventos.ts).
// Las claves del JSON son s0, s1... (secciones) y c0, c1... (campos), así los títulos pueden tener cualquier texto

export const OTROS_DATOS = 'Otros datos';

// Una sección sin campos es un único campo de texto con el título de la sección
export const camposDe = (seccion: Seccion): Campo[] => (seccion.campos.length ? seccion.campos : [{ nombre: seccion.titulo, tipo: 'texto' }]);

function esquemaDeCampo(campo: Campo) {
  if (campo.tipo === 'lista') return Schema.array({ items: Schema.string() });
  if (campo.tipo === 'escala') return Schema.array({ items: Schema.integer({ nullable: true }) });
  return Schema.string();
}

export function esquemaDeInforme(secciones: Seccion[]) {
  const properties = Object.fromEntries(
    secciones.map((seccion, i) => [`s${i}`, Schema.object({ properties: Object.fromEntries(camposDe(seccion).map((campo, j) => [`c${j}`, esquemaDeCampo(campo)])) })]),
  );
  return Schema.object({ properties: { ...properties, otros: Schema.string(), ...PROPIEDADES_EVENTOS } });
}

function descripcionDeCampo(campo: Campo, clave: string) {
  if (campo.tipo === 'lista') return `  ${clave} (${campo.nombre}): lista, un elemento por dato.`;
  if (campo.tipo === 'texto') return `  ${clave} (${campo.nombre}): texto.`;
  const { nombre, items } = ESCALAS[campo.escala!];
  const lineas = items.map((item, k) => `    ${k + 1}. ${item.texto}: ${item.opciones.map((o) => `${o.valor} = ${o.texto}`).join('; ')}`);
  return `  ${clave} (${campo.nombre}, escala ${nombre}): lista con la respuesta de cada ítem, en este orden; null si la médica no lo dijo.\n${lineas.join('\n')}`;
}

// Lo que se le pide a la IA, además de los datos de la consulta
export function instruccionesDeInforme(secciones: Seccion[]) {
  const partes = secciones.map((seccion, i) => {
    const campos = camposDe(seccion).map((campo, j) => descripcionDeCampo(campo, `c${j}`));
    return `s${i}: ${seccion.titulo}. Buscá: ${seccion.instruccion}.\n${campos.join('\n')}`;
  });
  return `Completá el informe de la consulta con esta plantilla. Respondé en JSON con una clave por sección y por campo:
${partes.join('\n')}
otros: lo que dijo la médica que no entra en ninguna sección (texto; vacío si no hay).
${INSTRUCCIONES_EVENTOS}

Reglas:
- Usá solo lo que la médica dijo o escribió en las notas. No inventes datos.
- No agregues diagnósticos, tratamientos ni interpretaciones que la médica no haya indicado.
- Si un campo no tiene información, dejalo vacío (texto vacío o lista vacía).
- En las escalas, poné solo la respuesta de cada ítem que la médica haya dicho, con los valores indicados. Nunca calcules el puntaje ni interpretes la escala: eso lo hace la app.
- Texto plano, sin markdown.`;
}

function campoDesdeRespuesta(campo: Campo, valor: unknown): InformeCampo {
  if (campo.tipo === 'escala') return { nombre: campo.nombre, tipo: 'escala', escala: campo.escala!, valor: respuestasValidas(campo.escala!, valor) };
  if (campo.tipo === 'lista') return { nombre: campo.nombre, tipo: 'lista', valor: Array.isArray(valor) ? valor.filter((v) => typeof v === 'string' && v.trim()) : [] };
  return { nombre: campo.nombre, tipo: 'texto', valor: typeof valor === 'string' ? valor.trim() : '' };
}

// Arma las secciones con la respuesta de la IA. Solo se leen las claves de la plantilla: cualquier otra cosa
// (por ejemplo, un puntaje que la IA haya agregado) se ignora
export function informeDesdeRespuesta(secciones: Seccion[], respuesta: Record<string, unknown>): InformeSeccion[] {
  const resultado = secciones.map((seccion, i) => {
    const valores = (respuesta[`s${i}`] ?? {}) as Record<string, unknown>;
    return { titulo: seccion.titulo, campos: camposDe(seccion).map((campo, j) => campoDesdeRespuesta(campo, valores[`c${j}`])) };
  });
  const otros = typeof respuesta['otros'] === 'string' ? respuesta['otros'].trim() : '';
  return otros ? [...resultado, { titulo: OTROS_DATOS, campos: [{ nombre: OTROS_DATOS, tipo: 'texto', valor: otros }] }] : resultado;
}

// Secciones vacías, para revisar a mano si la IA no está disponible
export const informeVacio = (secciones: Seccion[]) => informeDesdeRespuesta(secciones, {});

// Los informes de la v1 (y los importados) tienen solo texto: se muestran como una sección con un campo de texto
export function seccionesDe(informe: InformeGuardado): InformeSeccion[] {
  return informe.secciones ?? [{ titulo: 'Informe', campos: [{ nombre: 'Informe', tipo: 'texto', valor: informe.texto ?? '' }] }];
}

// Una escala que se llama como su campo (Pfeiffer) no repite el nombre
export function valorComoTexto(campo: InformeCampo) {
  if (campo.tipo === 'lista') return campo.valor.join('; ');
  if (campo.tipo === 'texto') return campo.valor;
  if (campo.valor.every((r) => r === null)) return '';
  const texto = resultado(campo.escala, campo.valor);
  return campo.nombre === ESCALAS[campo.escala].nombre ? texto.slice(campo.nombre.length + 2) : texto;
}

// Los campos con datos de una sección, ya en texto. Un campo único que se llama como su sección no repite el nombre
export function camposConDatos(seccion: InformeSeccion) {
  const conNombre = seccion.campos.length > 1 || seccion.campos[0]?.nombre !== seccion.titulo;
  return seccion.campos.map((campo) => ({ nombre: campo.nombre, texto: valorComoTexto(campo).trim(), conNombre })).filter((campo) => campo.texto);
}

// El informe en texto, para la historia que va a la IA y para el PDF. Los campos vacíos no van
export function seccionComoTexto(seccion: InformeSeccion) {
  const campos = camposConDatos(seccion);
  if (!campos.length) return `${seccion.titulo}: sin datos`;
  return campos[0].conNombre ? `${seccion.titulo}:\n${campos.map((c) => `- ${c.nombre}: ${c.texto}`).join('\n')}` : `${seccion.titulo}: ${campos[0].texto}`;
}

export function informeComoTexto(informe: InformeGuardado) {
  return informe.secciones ? informe.secciones.map(seccionComoTexto).join('\n') : (informe.texto ?? '');
}

// Para no cerrar una consulta con el informe vacío
export const conDatos = (secciones: InformeSeccion[]) =>
  secciones.some((s) =>
    s.campos.some((c) => (c.tipo === 'escala' ? c.valor.some((r) => r !== null) : c.tipo === 'lista' ? c.valor.some((v) => v.trim()) : c.valor.trim())),
  );

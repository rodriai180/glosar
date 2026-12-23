import { PlantillaInforme } from '../plantillas/tipos';
import { PlantillaCopia, TipoHistoria } from '../shared/modelo';

// Lo que comparten abrir una consulta (valores por defecto) y "Cambiar datos"

// La plantilla del tipo de historia, las propias de ese tipo y las que sirven para cualquiera
export function opcionesDePlantilla(todas: PlantillaInforme[], tipo: TipoHistoria) {
  return todas.filter((p) => p.tipoHistoria === tipo || p.tipoHistoria === null);
}

// La elegida para el tipo en Plantillas, si sigue entre las opciones; si no, la primera
export function plantillaPropuesta(opciones: PlantillaInforme[], propuestaId: string | undefined) {
  return opciones.find((p) => p.id === propuestaId) ?? opciones[0];
}

// La consulta guarda una copia: editar la plantilla después no cambia una consulta en curso
export function copiaDePlantilla({ id, nombre, secciones }: PlantillaCopia): PlantillaCopia {
  return { id, nombre, secciones };
}

export function esDeHoy(fecha: Date, ahora = new Date()) {
  return fecha.toDateString() === ahora.toDateString();
}

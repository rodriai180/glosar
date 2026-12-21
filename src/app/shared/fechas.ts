// Fecha y hora locales en el formato de <input type="datetime-local">
export const paraInput = (fecha: Date) => new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

// De AAAA-MM-DD (como se guarda) a DD/MM/AAAA (como se muestra)
export const fechaNacimientoLegible = (fechaNacimiento: string | null | undefined) => fechaNacimiento?.split('-').reverse().join('/');

export const inicioDelDia = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
export const sumarDias = (fecha: Date, dias: number) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
// La semana empieza el lunes
export const inicioDeSemana = (fecha: Date) => sumarDias(inicioDelDia(fecha), -((fecha.getDay() + 6) % 7));

// Años cumplidos a una fecha, desde AAAA-MM-DD
export function edad(fechaNacimiento: string, hoy = new Date()) {
  const [anio, mes, dia] = fechaNacimiento.split('-').map(Number);
  return hoy.getFullYear() - anio - (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia) ? 1 : 0);
}

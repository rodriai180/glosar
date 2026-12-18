// Fecha y hora locales en el formato de <input type="datetime-local">
export const paraInput = (fecha: Date) => new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export const inicioDelDia = (fecha: Date) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
export const sumarDias = (fecha: Date, dias: number) => new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);
// La semana empieza el lunes
export const inicioDeSemana = (fecha: Date) => sumarDias(inicioDelDia(fecha), -((fecha.getDay() + 6) % 7));

// Fecha y hora locales en el formato de <input type="datetime-local">
export const paraInput = (fecha: Date) => new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

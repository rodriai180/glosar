import { WritableSignal } from '@angular/core';

// Ejecuta una acción marcando ocupado antes y después, y mostrando un mensaje de error si falla.
// Si mensaje es una función y devuelve null, el error no se muestra (por ejemplo, cerrar una ventana sin elegir nada)
export async function conOcupado(
  ocupado: WritableSignal<boolean>,
  error: WritableSignal<string>,
  accion: () => Promise<unknown>,
  mensaje: string | ((error: unknown) => string | null),
) {
  ocupado.set(true);
  error.set('');
  try {
    await accion();
  } catch (e) {
    console.error(e);
    const texto = typeof mensaje === 'function' ? mensaje(e) : mensaje;
    if (texto) error.set(texto);
  } finally {
    ocupado.set(false);
  }
}

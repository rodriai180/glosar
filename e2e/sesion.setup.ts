// Ingresa una vez con la cuenta simulada del emulador de Auth y guarda la sesión (Firebase la guarda en IndexedDB).
// Las pantallas de ux.spec.ts la reusan: el ingreso por ventana emergente es lento y a veces no termina.
import { test as setup } from '@playwright/test';

export const SESION = '.verificar/sesion.json';

setup('sesion', async ({ page }) => {
  await page.goto('/login');
  const abierta = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Ingresar con Google' }).click();
  const ventana = await abierta;
  // La ventana del emulador muestra las cuentas antes de escuchar los toques (primero baja una librería externa):
  // un toque antes de que termine de cargar se pierde y el ingreso no sigue
  await ventana.waitForLoadState();
  await ventana.getByText('medica@glosar.test').click();
  await page.waitForURL(/\/desbloquear/);
  await page.context().storageState({ path: SESION, indexedDB: true });
});

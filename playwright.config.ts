import { copyFileSync, readdirSync, renameSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// OneDrive deja los archivos ya sincronizados como puntos de reanálisis: Node los ve como enlaces y Playwright los
// saltea ("No tests found"). Una copia con el mismo contenido vuelve a ser un archivo común
for (const archivo of readdirSync('e2e', { withFileTypes: true })) {
  if (!archivo.isSymbolicLink()) continue;
  copyFileSync(`e2e/${archivo.name}`, `e2e/${archivo.name}.tmp`);
  renameSync(`e2e/${archivo.name}.tmp`, `e2e/${archivo.name}`);
}

// 127.0.0.1 y no localhost: el emulador de Auth está en 127.0.0.1 y, si la página es de otro sitio,
// el navegador bloquea el almacenamiento del iframe de login.
// La sesión se crea una vez (e2e/sesion.setup.ts) y la reusan todas las pantallas.
const pantallas = { dependencies: ['sesion'], use: { storageState: '.verificar/sesion.json' } };

export default defineConfig({
  testDir: 'e2e',
  // Cada prueba entra por su cuenta y no depende del orden: se reparten entre los procesos
  fullyParallel: true,
  timeout: 60_000,
  use: { baseURL: 'http://127.0.0.1:4200' },
  webServer: {
    command: 'npm start -- --host 127.0.0.1',
    url: 'http://127.0.0.1:4200',
    reuseExistingServer: true,
    timeout: 240_000,
  },
  projects: [
    { name: 'sesion', testMatch: /sesion\.setup\.ts/, retries: 2 },
    {
      name: 'movil-chico',
      ...pantallas,
      use: {
        ...pantallas.use,
        viewport: { width: 360, height: 640 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'movil',
      ...pantallas,
      use: {
        ...pantallas.use,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'escritorio',
      ...pantallas,
      use: { ...pantallas.use, viewport: { width: 1280, height: 800 } },
    },
  ],
});

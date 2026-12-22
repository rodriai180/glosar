import { defineConfig } from '@playwright/test';

// 127.0.0.1 y no localhost: el emulador de Auth está en 127.0.0.1 y, si la página es de otro sitio,
// el navegador bloquea el almacenamiento del iframe de login.
// La sesión se crea una vez (e2e/sesion.setup.ts) y la reusan todas las pantallas.
const pantallas = { dependencies: ['sesion'], use: { storageState: '.verificar/sesion.json' } };

export default defineConfig({
  testDir: 'e2e',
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

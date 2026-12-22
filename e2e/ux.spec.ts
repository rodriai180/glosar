// Controles medibles de docs/UX.md. Cada pantalla nueva se agrega a RUTAS.
// Corre con `npm run ux`: emuladores propios y los datos de scripts/seed.mjs (médica, frase y pacientes de prueba).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

type Acceso = 'sin sesion' | 'sin clave' | 'completo';

// :paciente es María López; :abierta y :cerrada, sus consultas del seed. tocar: botón que se toca antes de medir (pestañas)
const RUTAS: { nombre: string; ruta: string; acceso?: Acceso; tocar?: string }[] = [
  { nombre: 'login', ruta: '/login', acceso: 'sin sesion' },
  { nombre: 'sin-acceso', ruta: '/sin-acceso', acceso: 'sin sesion' },
  { nombre: 'desbloquear', ruta: '/desbloquear', acceso: 'sin clave' },
  { nombre: 'inicio', ruta: '/' },
  { nombre: 'nuevo-paciente', ruta: '/pacientes/nuevo' },
  { nombre: 'paciente-consultas', ruta: '/pacientes/:paciente' },
  { nombre: 'paciente-chat', ruta: '/pacientes/:paciente', tocar: 'Chat' },
  { nombre: 'paciente-ficha', ruta: '/pacientes/:paciente', tocar: 'Ficha' },
  { nombre: 'paciente-evolucion', ruta: '/pacientes/:paciente', tocar: 'Evolución' },
  { nombre: 'nueva-consulta', ruta: '/pacientes/:paciente/consultas/nueva' },
  { nombre: 'consulta-abierta', ruta: '/pacientes/:paciente/consultas/:abierta' },
  { nombre: 'consulta-cerrada', ruta: '/pacientes/:paciente/consultas/:cerrada' },
  { nombre: 'cerrar-consulta', ruta: '/pacientes/:paciente/consultas/:abierta/cerrar' },
  { nombre: 'asistente', ruta: '/asistente' },
  { nombre: 'agenda', ruta: '/agenda' },
  { nombre: 'plantillas', ruta: '/plantillas' },
  { nombre: 'plantilla-nueva', ruta: '/plantillas/nueva' },
  { nombre: 'plantilla-vgi', ruta: '/plantillas/tipo-vgi' },
  { nombre: 'guias', ruta: '/guias' },
  { nombre: 'importar', ruta: '/importar' },
  { nombre: 'registro', ruta: '/registro' },
  { nombre: 'configuracion', ruta: '/configuracion' },
  { nombre: 'prueba-ia', ruta: '/prueba-ia' },
];

const FRASE = 'frase de prueba de glosar'; // la del seed (scripts/AGENTS.md)

// Servicios reales de Google que la app usa en desarrollo: un test nunca llama a la IA ni toca el App Check de producción.
// Se bloquean, y los errores de consola que deja ese bloqueo no son de la app.
const EXTERNOS =
  /firebasevertexai\.googleapis\.com|generativelanguage\.googleapis\.com|firebaseappcheck\.googleapis\.com/;

// La sesión ya viene de e2e/sesion.setup.ts; la clave vive en memoria, así que cada carga de página pide la frase
async function desbloquear(page: Page) {
  await page.waitForURL(/\/desbloquear/);
  await page.getByLabel('Frase secreta').fill(FRASE);
  await page.getByRole('button', { name: 'Desbloquear', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/desbloquear'));
}

// Ids del seed que piden las rutas, sacados de los links de la app
async function idsDelSeed(page: Page) {
  await page.goto('/');
  await desbloquear(page);
  const maria = page.getByRole('link', { name: /María López/ });
  const paciente = (await maria.getAttribute('href'))!.split('/').pop()!;
  await maria.click();
  const consulta = async (motivo: string) =>
    (await page.getByRole('link', { name: new RegExp(motivo) }).getAttribute('href'))!
      .split('/')
      .pop()!;
  return {
    paciente,
    abierta: await consulta('Dolor lumbar'),
    cerrada: await consulta('Control de presión arterial'),
  };
}

for (const { nombre, ruta, acceso = 'completo', tocar } of RUTAS) {
  test.describe(() => {
    if (acceso === 'sin sesion') test.use({ storageState: { cookies: [], origins: [] } });
    test(nombre, async ({ page }, info) => {
      const errores: string[] = [];
      page.on('pageerror', (e) => errores.push(e.message));
      page.on(
        'console',
        (m) => m.type() === 'error' && !EXTERNOS.test(m.location().url) && errores.push(m.text()),
      );

      await page.route(EXTERNOS, (r) => r.abort());
      const ids: Record<string, string> = ruta.includes(':') ? await idsDelSeed(page) : {};
      await page.goto(ruta.replace(/:(\w+)/g, (_, clave) => ids[clave]));
      if (acceso === 'completo') await desbloquear(page);
      if (tocar) await page.getByRole('button', { name: tocar, exact: true }).click();
      await page.locator('body').waitFor();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `e2e/capturas/${info.project.name}/${nombre}.png` });

      const celular = info.project.name.startsWith('movil');
      const medidas = await page.evaluate(() => {
        const visibles = (selector: string) =>
          [...document.querySelectorAll<HTMLElement>(selector)].filter(
            (e) => e.checkVisibility() && e.getClientRects().length > 0,
          );
        const describir = (e: HTMLElement) =>
          `${e.tagName.toLowerCase()} "${(e.innerText || e.getAttribute('aria-label') || e.id).trim().slice(0, 30)}"`;
        // Un link dentro de un párrafo no necesita 44 px. Una casilla cuenta con su etiqueta.
        const chicos = visibles(
          'button, a[href], select, input:not([type=hidden]), textarea, [role=button]',
        )
          .filter((e) => !(e.tagName === 'A' && e.closest('p')))
          .map((e) => ({ e, r: (e.closest('label') ?? e).getBoundingClientRect() }))
          .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
          .map(({ e, r }) => `${describir(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        const letraChica = visibles(
          'input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea',
        )
          .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
          .map(describir);
        return {
          sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          chicos,
          letraChica,
        };
      });
      const axe = await new AxeBuilder({ page }).analyze();
      const graves = axe.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

      expect.soft(medidas.sobra, 'píxeles que se salen de ancho').toBeLessThanOrEqual(0);
      if (celular) {
        expect.soft(medidas.chicos, 'zonas táctiles menores a 44 px').toEqual([]);
        expect.soft(medidas.letraChica, 'campos con letra menor a 16 px').toEqual([]);
      }
      expect.soft(graves, 'accesibilidad').toEqual([]);
      expect.soft(errores, 'errores en consola').toEqual([]);
    });
  });
}

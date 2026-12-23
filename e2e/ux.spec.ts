// Controles medibles de docs/UX.md. Cada pantalla nueva se agrega a RUTAS.
// Corre con `npm run ux`: emuladores propios y los datos de scripts/seed.mjs (médica, frase y pacientes de prueba).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { desbloquear, EXTERNOS, microfonoFalso, simularIa } from './ayudas';

type Acceso = 'sin sesion' | 'sin clave' | 'completo';

// :paciente es María López; :abierta y :cerrada, sus consultas del seed. tocar: botón que se toca antes de medir (pestañas).
// ia: lo que responde la IA simulada en esa pantalla (simularIa)
const RUTAS: { nombre: string; ruta: string; acceso?: Acceso; tocar?: string; ia?: string }[] = [
  { nombre: 'login', ruta: '/login', acceso: 'sin sesion' },
  { nombre: 'sin-acceso', ruta: '/sin-acceso', acceso: 'sin sesion' },
  { nombre: 'desbloquear', ruta: '/desbloquear', acceso: 'sin clave' },
  { nombre: 'inicio', ruta: '/' },
  { nombre: 'menu', ruta: '/', tocar: 'Menú' },
  { nombre: 'nuevo-paciente', ruta: '/pacientes/nuevo' },
  { nombre: 'paciente-consultas', ruta: '/pacientes/:paciente' },
  { nombre: 'paciente-chat', ruta: '/pacientes/:paciente', tocar: 'Chat' },
  { nombre: 'paciente-ficha', ruta: '/pacientes/:paciente', tocar: 'Ficha' },
  { nombre: 'paciente-evolucion', ruta: '/pacientes/:paciente', tocar: 'Evolución' },
  { nombre: 'nueva-consulta', ruta: '/pacientes/:paciente/consultas/nueva' },
  { nombre: 'consulta-abierta', ruta: '/pacientes/:paciente/consultas/:abierta' },
  { nombre: 'consulta-cerrada', ruta: '/pacientes/:paciente/consultas/:cerrada' },
  {
    nombre: 'cerrar-consulta',
    ruta: '/pacientes/:paciente/consultas/:abierta/cerrar',
    // En el orden de la plantilla de Medicina interna: Antecedentes, Motivo de consulta
    ia: JSON.stringify({ s0: { c0: 'Hipertensión arterial en tratamiento.' }, s1: { c0: 'Dolor lumbar de una semana, sin irradiación.' }, medicacion: [], paraclinica: [] }),
  },
  { nombre: 'cerrar-consulta-cerrada', ruta: '/pacientes/:paciente/consultas/:cerrada/cerrar' },
  { nombre: 'asistente', ruta: '/', tocar: 'Asistente' },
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

type Medida = 'zonas táctiles' | 'letra chica';

// Fallas conocidas que resuelve una parte posterior de la fase 3 (docs/plan/PLAN_FASE-3.md). Es la única forma
// permitida de saltear una medida: cada parte borra las suyas y la parte 5 deja la lista vacía.
const PENDIENTES: { pantalla: string; medida: Medida; parte: number }[] = [
];
const pendiente = (pantalla: string, medida: Medida) =>
  PENDIENTES.some((p) => p.pantalla === pantalla && p.medida === medida);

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

// Medidas de docs/UX.md sobre lo que está en pantalla: ancho, zonas táctiles y letra (en el celular) y accesibilidad
async function medir(page: Page, nombre: string, celular: boolean) {
  const medidas = await page.evaluate(() => {
    const visibles = (selector: string) =>
      [...document.querySelectorAll<HTMLElement>(selector)].filter(
        (e) => e.checkVisibility() && e.getClientRects().length > 0,
      );
    const describir = (e: HTMLElement) =>
      `${e.tagName.toLowerCase()} "${(e.innerText || e.getAttribute('aria-label') || e.id).trim().slice(0, 30)}"`;
    // Un link dentro de un párrafo con texto propio no necesita 44 px; una fila de links sí. Una casilla cuenta con su etiqueta.
    const conTextoPropio = (p: HTMLElement) =>
      [...p.querySelectorAll('a')]
        .reduce((texto, a) => texto.replace(a.innerText, ''), p.innerText)
        .replace(/[\s·,|/-]/g, '') !== '';
    const chicos = visibles(
      'button, a[href], select, input:not([type=hidden]), textarea, [role=button]',
    )
      .filter((e) => !(e.tagName === 'A' && e.closest('p') && conTextoPropio(e.closest('p')!)))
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
    if (!pendiente(nombre, 'zonas táctiles'))
      expect.soft(medidas.chicos, 'zonas táctiles menores a 44 px').toEqual([]);
    if (!pendiente(nombre, 'letra chica'))
      expect.soft(medidas.letraChica, 'campos con letra menor a 16 px').toEqual([]);
  }
  expect.soft(graves, 'accesibilidad').toEqual([]);
}

// La letra del sistema agrandada: toda la app mide en rem, así que alcanza con agrandar la de la página
const letra130 = (page: Page) => page.evaluate(() => (document.documentElement.style.fontSize = '130%'));

// Con la letra al 130 % nada se sale de la pantalla ni queda cortado dentro de su caja
async function medirLetraGrande(page: Page) {
  await letra130(page);
  await page.waitForTimeout(200);
  const cortados = await page.evaluate(() => {
    const visibles = [...document.querySelectorAll<HTMLElement>('main *, nav *, dialog[open] *')].filter(
      (e) => e.checkVisibility() && e.getClientRects().length > 0 && !e.closest('svg'),
    );
    return visibles
      .filter((e) => {
        const r = e.getBoundingClientRect();
        const campo = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName);
        const enLinea = getComputedStyle(e).display.startsWith('inline') && e.tagName !== 'BUTTON';
        const conTexto = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
        return r.right > document.documentElement.clientWidth + 1 || r.left < -1 || (conTexto && !campo && !enLinea && e.scrollWidth > e.clientWidth + 1);
      })
      .map((e) => `${e.tagName.toLowerCase()} "${e.innerText.trim().slice(0, 40)}"`);
  });
  expect.soft(cortados, 'cortado con la letra al 130 %').toEqual([]);
  expect.soft(await ayudasCortadas(page), 'texto de ayuda cortado al 130 %').toEqual([]);
}

// El texto de ayuda de un campo vacío entra entero: en una línea si es un input, en su alto si es una caja de texto
const ayudasCortadas = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input[placeholder], textarea[placeholder]')]
      .filter((e) => e.checkVisibility() && e.placeholder)
      .filter((e) => {
        const estilo = getComputedStyle(e);
        // No clientWidth: en los input, Chrome ya le descuenta el relleno
        const interior = (total: number, ...bordes: string[]) => bordes.reduce((queda, borde) => queda - parseFloat(borde), total);
        const ancho = interior(e.offsetWidth, estilo.paddingLeft, estilo.paddingRight, estilo.borderLeftWidth, estilo.borderRightWidth);
        const alto = interior(e.offsetHeight, estilo.paddingTop, estilo.paddingBottom, estilo.borderTopWidth, estilo.borderBottomWidth);
        const prueba = document.body.appendChild(document.createElement('div'));
        prueba.textContent = e.placeholder;
        const enLinea = e.tagName === 'INPUT';
        Object.assign(prueba.style, { position: 'absolute', font: estilo.font, lineHeight: estilo.lineHeight, width: enLinea ? 'max-content' : `${ancho}px` });
        const corta = enLinea ? prueba.offsetWidth > ancho + 1 : prueba.offsetHeight > alto + 1;
        prueba.remove();
        return corta;
      })
      .map((e) => e.placeholder),
  );

for (const { nombre, ruta, acceso = 'completo', tocar, ia } of RUTAS) {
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
      if (ia) await simularIa(page, ia);
      const ids: Record<string, string> = ruta.includes(':') ? await idsDelSeed(page) : {};
      await page.goto(ruta.replace(/:(\w+)/g, (_, clave) => ids[clave]));
      if (acceso === 'completo') await desbloquear(page);
      // En escritorio el Menú está siempre a la vista: no tiene botón
      if (tocar && !(nombre === 'menu' && !info.project.name.startsWith('movil'))) await page.getByRole('button', { name: tocar, exact: true }).click();
      // Con la IA simulada, se mide la pantalla con lo que respondió (en el cierre, el borrador del informe)
      if (ia) await expect(page.getByRole('button', { name: 'Confirmar y cerrar' })).toBeVisible({ timeout: 15000 });
      await page.locator('body').waitFor();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `e2e/capturas/${info.project.name}/${nombre}.png` });

      const celular = info.project.name.startsWith('movil');
      await medir(page, nombre, celular);
      if (celular) {
        expect.soft(await ayudasCortadas(page), 'texto de ayuda cortado').toEqual([]);
        await medirLetraGrande(page);
        await page.screenshot({ path: `e2e/capturas/${info.project.name}/letra-130/${nombre}.png` });
      }
      expect.soft(errores, 'errores en consola').toEqual([]);

      // Se corta la conexión: lo dice arriba, sin borrar lo que ya se veía ni tapar cómo salir
      const antes = (await page.locator('main').innerText()).length;
      await page.context().setOffline(true);
      const franja = page.getByText('Sin conexión. Dejá la app abierta.');
      await expect.soft(franja).toBeVisible();
      expect.soft((await page.locator('main').innerText()).length, 'texto que queda sin conexión').toBeGreaterThan(antes / 2);
      const volver = page.locator('app-volver.fijo a');
      if (await volver.count()) {
        const [f, v] = [await franja.boundingBox(), await volver.boundingBox()];
        expect.soft(v!.y, 'Volver debajo de la franja').toBeGreaterThanOrEqual(f!.y + f!.height - 1);
      }
      if (celular) await page.screenshot({ path: `e2e/capturas/${info.project.name}/sin-conexion/${nombre}.png` });
    });
  });
}

// Lo que se pega al bajar la pantalla no queda debajo de la barra ni de "Volver". Con una conversación larga, a mitad de camino
for (const letra of [100, 130]) {
  test(`nada fijo se tapa con la letra al ${letra} %`, async ({ page }, info) => {
    test.skip(letra === 130 && !info.project.name.startsWith('movil'), 'solo celular');
    if (letra === 130)
      await page.addInitScript(() => addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '130%')));
    await page.route(EXTERNOS, (r) => r.abort());
    const ids = await idsDelSeed(page);
    // alargar: lo que se estira para que haya por dónde bajar
    const seVe = async (selector: string, alargar = 'app-chat ol') => {
      await page.locator(alargar).evaluate((lista) => (lista.style.minHeight = '3000px'));
      await page.evaluate(() => scrollTo(0, 1000));
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(1000);
      // El punto de arriba y el de abajo del elemento son suyos, no de algo que lo tapa
      const tapado = await page.locator(selector).evaluate((e) => {
        const r = e.getBoundingClientRect();
        return [r.top + 2, r.bottom - 2].filter((y) => !e.contains(document.elementFromPoint(r.left + r.width / 2, y)));
      });
      expect.soft(tapado, selector).toEqual([]);
    };
    // En el celular "Nueva consulta" queda abajo, sobre la barra; en escritorio, en su lugar
    if (info.project.name.startsWith('movil')) await seVe('a.nueva-consulta', '.consultas');
    await page.getByRole('button', { name: 'Chat', exact: true }).click();
    await seVe('app-chat form');
    await page.goto('/');
    await desbloquear(page);
    await seVe('[role=search]', 'app-lista-pacientes .lista');
    await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['abierta']}`);
    await desbloquear(page);
    await seVe('app-volver');
    // Grabar, la acción principal, fija abajo (faltantes ya no es fijo: está en "Más opciones")
    await seVe('app-nota-de-voz button');
    await seVe('app-chat form');
    // Al cerrar, "Confirmar y cerrar" queda fijo abajo mientras se lee el borrador
    await simularIa(page, JSON.stringify({ s0: { c0: 'Dolor lumbar de una semana.' } }));
    await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['abierta']}/cerrar`);
    await desbloquear(page);
    await expect(page.getByRole('button', { name: 'Confirmar y cerrar' })).toBeVisible({ timeout: 15000 });
    await seVe('.confirmar', 'app-revisar-informe');
  });
}

// La burbuja del asistente está encima de todas las pantallas con barra: al final de cada una, ningún botón ni campo queda debajo
// En dos pruebas, para que corran a la vez
for (const parte of ['paciente y consulta', 'el resto'])
test(`la burbuja del asistente no tapa nada: ${parte}`, async ({ page }, info) => {
  await page.route(EXTERNOS, (r) => r.abort());
  const ids = await idsDelSeed(page);
  const burbuja = page.getByRole('button', { name: 'Asistente', exact: true });
  const libre = async (donde: string) => {
    await expect(burbuja).toBeVisible();
    for (const letra of ['100%', '130%']) {
      await page.evaluate((l) => (document.documentElement.style.fontSize = l), letra);
      const medirTapados = () => burbuja.evaluate((b) => {
        scrollTo(0, document.documentElement.scrollHeight);
        const r = b.getBoundingClientRect();
        return [...document.querySelectorAll<HTMLElement>('main :is(a, button, input, textarea, select, summary), nav.barra :is(a, button), app-chat li')]
          .filter((e) => e.checkVisibility() && !e.closest('dialog'))
          .filter((e) => {
            const s = e.getBoundingClientRect();
            return s.width > 0 && s.left < r.right && s.right > r.left && s.top < r.bottom && s.bottom > r.top;
          })
          .map((e) => `${e.tagName.toLowerCase()} "${(e.innerText || e.id).trim().slice(0, 30)}"`);
      });
      // Mientras llegan los datos la pantalla crece y el final se corre: vale lo que queda al quedarse quieta
      await expect.soft.poll(medirTapados, { message: `${donde}, letra al ${letra}`, timeout: 5000 }).toEqual([]);
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  };
  if (parte === 'el resto') {
    for (const ruta of ['/', '/agenda', '/pacientes/nuevo', '/plantillas', '/plantillas/nueva', '/plantillas/tipo-vgi', '/guias', '/importar', '/registro', '/configuracion']) {
      // Sin recargar la app: cada recarga pide la frase
      await page.evaluate((r) => {
        history.pushState(null, '', r);
        dispatchEvent(new PopStateEvent('popstate'));
      }, ruta);
      await expect(page.locator('main h1')).toBeVisible();
      await page.waitForTimeout(500);
      expect(new URL(page.url()).pathname).toBe(ruta);
      await libre(ruta);
    }
    return;
  }
  await libre('paciente: consultas');
  const alto = async () => (await page.locator('.pestanas').boundingBox())!.y + (await page.evaluate(() => scrollY));
  const pestanas = await alto();
  for (const pestana of ['Chat', 'Ficha', 'Evolución']) {
    await page.getByRole('button', { name: pestana, exact: true }).click();
    await page.waitForTimeout(300);
    expect.soft(Math.abs((await alto()) - pestanas), `las pestañas no se mueven en ${pestana}`).toBeLessThan(1);
    await libre(`paciente: ${pestana}`);
    if (pestana === 'Chat') await page.screenshot({ path: `e2e/capturas/${info.project.name}/burbuja-chat.png` });
  }
  await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['cerrada']}`);
  await desbloquear(page);
  await page.waitForTimeout(500);
  await libre('consulta cerrada');
  await page.screenshot({ path: `e2e/capturas/${info.project.name}/burbuja-consulta-cerrada.png` });
  await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['abierta']}`);
  await desbloquear(page);
  await expect(page.getByRole('button', { name: 'Grabar', exact: true })).toBeVisible();
  await expect(burbuja).toBeHidden();
});

// Lo que los tests de unidad no ven: el modal de verdad, el tamaño de la ventana, Escape y dónde queda la conversación
test('el chat flotante abre sobre la pantalla, avisa si cierra grabando y conserva la conversación', async ({ page }, info) => {
  await page.route(EXTERNOS, (r) => r.abort());
  await microfonoFalso(page);
  await simularIa(page, ({ tools }) => ({
    text: tools ? 'Hoy ves a Juan Pérez a las 10. '.repeat(12) : JSON.stringify({ texto: '¿A quién veo hoy?', cerrar: false }),
  }));
  const celular = info.project.name.startsWith('movil');
  await page.goto('/agenda');
  await desbloquear(page);
  const ventana = page.getByRole('dialog', { name: 'Asistente' });
  const abrir = async () => {
    await page.getByRole('button', { name: 'Asistente', exact: true }).click();
    await expect(ventana.getByRole('button', { name: 'Grabar', exact: true })).toBeInViewport({ ratio: 1 });
  };
  await abrir();
  const caja = (await ventana.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  if (celular) {
    expect([caja.x, caja.width, Math.round(caja.y + caja.height)]).toEqual([0, width, height]);
    // La franja del Menú, y con ella el aviso de sin conexión, quedan a la vista
    expect(caja.y).toBeGreaterThanOrEqual(48);
  } else {
    expect(caja.width).toBeLessThan(width / 2);
    expect(caja.x).toBeGreaterThan(width / 2);
  }
  await ventana.getByRole('button', { name: 'Grabar', exact: true }).click();
  await expect(ventana.getByRole('button', { name: /Detener/ })).toBeVisible();
  await page.screenshot({ path: `e2e/capturas/${info.project.name}/asistente-grabando.png` });
  let preguntas = 0;
  page.once('dialog', (d) => (preguntas++, d.dismiss()));
  await page.keyboard.press('Escape');
  await expect.poll(() => preguntas).toBe(1);
  await expect(ventana).toBeVisible();
  for (let i = 0; i < 2; i++) {
    if (i) await ventana.getByRole('button', { name: 'Grabar', exact: true }).click();
    await ventana.getByRole('button', { name: /Detener/ }).click();
    await expect(ventana.locator('li.ia')).toHaveCount(i + 1, { timeout: 15000 });
  }
  // Entero y sin que lo tape Grabar
  const seVeElFinal = () =>
    expect
      .poll(() =>
        ventana.locator('li.ia time').last().evaluate((e) => {
          const r = e.getBoundingClientRect();
          return e.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 2));
        }),
      )
      .toBe(true);
  await seVeElFinal();
  await page.screenshot({ path: `e2e/capturas/${info.project.name}/asistente-conversacion.png` });
  await medir(page, 'asistente-conversacion', celular);
  await page.keyboard.press('Escape');
  await expect(ventana).toBeHidden();
  await expect(page).toHaveURL(/\/agenda$/);
  await abrir();
  await seVeElFinal();
});

test('si la orden termina con el chat cerrado no cambia de pantalla, y al abrirlo "Ir a la consulta" está a la vista', async ({ page }, info) => {
  await page.route(EXTERNOS, (r) => r.abort());
  await microfonoFalso(page);
  const { paciente } = await idsDelSeed(page);
  await simularIa(page, ({ contents, tools }) => {
    if (!tools) return { text: JSON.stringify({ texto: 'Abrí una consulta nueva para María', cerrar: false }) };
    if ('functionResponse' in contents.at(-1)!.parts[0]) return { text: 'Te abrí la consulta de María López. '.repeat(20) };
    return { functionCall: { name: 'abrir_consulta_nueva', args: { paciente_id: paciente } } };
  });
  // La IA tarda: da tiempo a cerrar el chat
  await page.route(/:generateContent/, async (r) => {
    await new Promise((seguir) => setTimeout(seguir, 700));
    await r.fallback();
  });
  await page.goto('/pacientes/nuevo');
  await desbloquear(page);
  const ventana = page.getByRole('dialog', { name: 'Asistente' });
  await page.getByRole('button', { name: 'Asistente', exact: true }).click();
  await ventana.getByRole('button', { name: 'Grabar', exact: true }).click();
  await ventana.getByRole('button', { name: /Detener/ }).click();
  await ventana.getByRole('button', { name: 'Cerrar', exact: true }).click();
  // Cerrada, la ventana no existe para getByRole
  await expect(page.locator('app-asistente li.ia')).toBeAttached({ timeout: 20000 });
  await expect(page).toHaveURL(/\/pacientes\/nuevo$/);
  await page.getByRole('button', { name: 'Asistente', exact: true }).click();
  await expect(ventana.getByRole('button', { name: 'Ir a la consulta' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `e2e/capturas/${info.project.name}/asistente-ir.png` });
  await medir(page, 'asistente-ir', info.project.name.startsWith('movil'));
});

test('la consulta cerrada abre arriba, con el nombre y Volver a la vista', async ({ page }) => {
  await page.route(EXTERNOS, (r) => r.abort());
  const ids = await idsDelSeed(page);
  await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['cerrada']}`);
  await desbloquear(page);
  await expect(page.locator('app-chat ol li').first()).toBeAttached();
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { name: 'María López' })).toBeInViewport();
  await expect(page.locator('app-volver a')).toBeInViewport();
});

// Sin señal al abrir, Firestore no responde (acá se le corta el paso). Tarda unos 10 segundos en darse por desconectado
test('si la app se abre sin señal lo dice, y al volver "Reintentar" sigue', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil-chico', 'alcanza con una vez');
  await page.route(EXTERNOS, (r) => r.abort());
  const FIRESTORE = /127\.0\.0\.1:8080/;
  await page.route(FIRESTORE, (r) => r.abort());
  await page.goto('/');
  await expect(page.getByText('No se pudo abrir la pantalla.')).toBeVisible({ timeout: 25000 });
  await page.unroute(FIRESTORE);
  await expect(async () => {
    const reintentar = page.getByRole('button', { name: 'Reintentar' });
    if (await reintentar.isVisible()) await reintentar.click();
    await expect(page.getByLabel('Frase secreta')).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 25000 });
});

// Lo que hace el navegador y los tests de unidad no ven: foco, Escape, botón atrás y teclado
test('el Menú recibe el foco y cierra con Escape, tocando afuera y con atrás', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('movil'), 'solo celular');
  await page.route(EXTERNOS, (r) => r.abort());
  await page.goto('/');
  await desbloquear(page);
  const menu = page.getByRole('dialog', { name: 'Menú' });
  const abrir = async () => {
    await page.getByRole('button', { name: 'Menú', exact: true }).click();
    await expect(menu).toBeVisible();
  };
  const boton = (await page.getByRole('button', { name: 'Menú', exact: true }).boundingBox())!;
  expect([boton.x, boton.y], 'Menú arriba a la izquierda').toEqual([0, 0]);
  await abrir();
  expect(await menu.evaluate((m) => m.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await abrir();
  await page.mouse.click(page.viewportSize()!.width - 10, 300);
  await expect(menu).toBeHidden();
  await page.getByRole('link', { name: 'Agenda', exact: true }).click();
  await page.waitForURL('**/agenda');
  await abrir();
  await page.goBack();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
});

test('en escritorio el Menú queda fijo a la izquierda, la barra sin íconos y el contenido usa todo el ancho', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'solo escritorio');
  await page.route(EXTERNOS, (r) => r.abort());
  await page.goto('/');
  await desbloquear(page);
  const lateral = page.getByRole('complementary', { name: 'Menú' });
  await expect(page.getByRole('button', { name: 'Menú', exact: true })).toBeHidden();
  await lateral.getByRole('link', { name: 'Registro de accesos' }).click();
  await page.waitForURL('**/registro');
  // 768 px: el ancho más chico de escritorio
  for (const width of [1280, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const caja = (await lateral.boundingBox())!;
    expect([caja.x, caja.y, caja.height]).toEqual([0, 0, 800]);
    const main = (await page.locator('main').boundingBox())!;
    // El borde del body: descuenta el lugar reservado para la barra de desplazamiento (scrollbar-gutter)
    const ancho = await page.evaluate(() => document.body.getBoundingClientRect().right);
    expect([main.x, main.x + main.width]).toEqual([caja.width, ancho]);
    expect((await page.locator('nav.barra a').first().boundingBox())!.x).toBe(caja.width);
    await expect(page.locator('nav.barra svg').first()).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `e2e/capturas/escritorio/lateral-${width}.png` });
  }
});

test('la barra se esconde al escribir en el celular y Enviar funciona al primer toque', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('movil'), 'solo celular');
  await page.route(EXTERNOS, (r) => r.abort());
  await idsDelSeed(page);
  await page.getByRole('button', { name: 'Chat', exact: true }).click();
  const texto = `Nota de prueba ${info.project.name}`;
  await page.locator('app-chat textarea').tap();
  await expect(page.locator('nav.barra a').first()).toBeHidden();
  await expect(page.getByRole('button', { name: 'Menú', exact: true })).toBeVisible();
  await page.locator('app-chat textarea').fill(texto);
  await page.getByRole('button', { name: 'Enviar', exact: true }).tap();
  await expect(page.locator('app-chat ol').getByText(texto, { exact: true })).toBeVisible();
  await expect(page.locator('nav.barra a').first()).toBeVisible();
});

test('las cuatro pestañas del paciente entran sin cortarse', async ({ page }) => {
  await page.route(EXTERNOS, (r) => r.abort());
  await idsDelSeed(page);
  const cortadas = await page.locator('.pestanas button').evaluateAll((botones) =>
    botones
      .filter((b) => b.scrollWidth > b.clientWidth || b.getBoundingClientRect().right > innerWidth)
      .map((b) => b.textContent!.trim()),
  );
  expect(cortadas).toEqual([]);
});

// Los estados de la nota de voz que no se ven al entrar: grabando y transcripción fallida. El micrófono es falso y la IA
// está bloqueada (EXTERNOS), así que la transcripción falla siempre. Sin control de consola: el fallo se registra a propósito
test('grabando y con la transcripción fallida, la consulta entra en pantalla', async ({ page }, info) => {
  await page.route(EXTERNOS, (r) => r.abort());
  await microfonoFalso(page);
  const ids = await idsDelSeed(page);
  const celular = info.project.name.startsWith('movil');
  const capturar = async (nombre: string) => {
    await page.screenshot({ path: `e2e/capturas/${info.project.name}/${nombre}.png` });
    await medir(page, nombre, celular);
  };
  const grabarYFallar = async (boton: string) => {
    await page.getByRole('button', { name: boton, exact: true }).click();
    const detener = page.getByRole('button', { name: /Detener/ });
    await expect(detener).toBeVisible();
    return async () => {
      await detener.click();
      await expect(page.getByRole('button', { name: 'Reintentar', exact: true })).toBeVisible({ timeout: 30000 });
    };
  };

  await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['abierta']}`);
  await desbloquear(page);
  const fallar = await grabarYFallar('Grabar');
  await capturar('consulta-grabando');
  await fallar();
  await capturar('consulta-fallo');
  await page.getByRole('button', { name: 'Descartar la grabación' }).click();
  await expect(page.getByRole('button', { name: 'Grabar', exact: true })).toBeVisible();

  await page.goto(`/pacientes/${ids['paciente']}/consultas/${ids['cerrada']}`);
  await desbloquear(page);
  await (await grabarYFallar('Grabar nota de voz'))();
  await capturar('consulta-cerrada-fallo');
});

// Las tareas clave de docs/UX.md (T1, T2 y T3) a 360 px, contando los toques: falla si pasan el máximo de esa tabla.
// El micrófono y la IA son simulados. Los datos son los de scripts/seed.mjs; T1 usa a José, para no cambiar las pantallas
// de María que mide ux.spec.ts
import { expect, test, type Locator, type Page } from '@playwright/test';
import { desbloquear, EXTERNOS, microfonoFalso, type PedidoIa, simularIa } from './ayudas';

let toques = 0;
async function tocar(elemento: Locator) {
  await elemento.tap();
  toques++;
}

// Sin contar el desbloqueo, que no es parte de ninguna tarea
async function abrirInicio(page: Page) {
  await page.goto('/');
  await desbloquear(page);
  await expect(page.getByRole('heading', { name: 'Pacientes' })).toBeVisible();
  toques = 0;
}

const boton = (page: Page, nombre: string | RegExp) => page.getByRole('button', { name: nombre, exact: true });
const link = (page: Page, nombre: string | RegExp) => page.getByRole('link', { name: nombre, exact: true });

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'movil-chico', 'los toques se cuentan una vez, a 360 px');
  await page.route(EXTERNOS, (r) => r.abort());
  await microfonoFalso(page);
});

test('T1: documentar una consulta hablando, en 6 toques o menos', async ({ page }) => {
  await simularIa(page, ({ contents }) => {
    const conAudio = contents.some((c) => c.parts.some((p) => 'inlineData' in p));
    return {
      text: conAudio
        ? JSON.stringify({ texto: 'Dolor de garganta desde ayer.', cerrar: false, secciones: [], pendientes: [] })
        : JSON.stringify({ s1: { c0: 'Dolor de garganta desde ayer.' }, medicacion: [], paraclinica: [] }),
    };
  });
  await abrirInicio(page);
  await tocar(page.getByRole('link', { name: /José Martínez/ }));
  await tocar(link(page, 'Nueva consulta'));
  await tocar(boton(page, 'Grabar'));
  await tocar(boton(page, /Detener/));
  await expect(page.locator('app-chat ol').getByText('Dolor de garganta desde ayer.')).toBeVisible();
  await tocar(link(page, 'Cerrar consulta'));
  await tocar(boton(page, 'Confirmar y cerrar'));
  await expect(page.getByRole('heading', { name: 'Consulta cerrada' })).toBeVisible();
  await expect(page.locator('app-vista-informe')).toContainText('Dolor de garganta desde ayer.');
  expect(toques).toBeLessThanOrEqual(6);
});

test('T2: un informe anterior y la medicación en una fecha, en 2 toques desde el paciente', async ({ page }) => {
  await abrirInicio(page);
  await page.getByRole('link', { name: /María López/ }).tap();
  await tocar(boton(page, 'Ficha'));
  await tocar(page.locator('app-ficha summary').filter({ hasText: 'Control de presión arterial' }));
  await expect(page.locator('app-vista-informe').filter({ hasText: 'PA 130/85' })).toBeVisible();
  expect(toques).toBeLessThanOrEqual(2);

  toques = 0;
  await tocar(boton(page, 'Evolución'));
  const fecha = page.getByRole('group', { name: 'Medicación al' }).getByRole('button').nth(1);
  await tocar(fecha);
  await expect(fecha).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.vigentes')).toContainText('Enalapril');
  expect(toques).toBeLessThanOrEqual(2);
});

test('T3: ver el día en 1 toque y agendar por voz en 3', async ({ page }) => {
  const manana = new Date();
  manana.setDate(manana.getDate() + 1);
  const dia = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;
  // Busca al paciente, agenda con el id que devolvió la app y lo cuenta, como lo haría Gemini
  await simularIa(page, ({ contents, tools }: PedidoIa) => {
    if (!tools) return { text: JSON.stringify({ texto: 'Agendá a Juan Pérez mañana a las 10', cerrar: false }) };
    const ultima = contents.at(-1)!.parts[0]['functionResponse'] as { name: string; response: { pacientes?: { id: string }[]; agendada?: boolean } } | undefined;
    if (!ultima) return { functionCall: { name: 'buscar_paciente', args: { texto: 'Juan' } } };
    if (ultima.name === 'buscar_paciente') return { functionCall: { name: 'crear_cita', args: { paciente_id: ultima.response.pacientes![0].id, inicio: `${dia}T10:00` } } };
    return { text: ultima.response.agendada ? 'Listo, agendado para mañana a las 10.' : 'No se pudo agendar.' };
  });
  await abrirInicio(page);
  await tocar(link(page, 'Agenda'));
  await expect(page.locator('.citas')).toContainText('Juan Pérez');
  expect(toques).toBeLessThanOrEqual(1);

  await link(page, 'Pacientes').tap();
  toques = 0;
  await tocar(boton(page, 'Asistente'));
  await tocar(boton(page, 'Grabar'));
  await tocar(boton(page, /Detener/));
  // Son cuatro idas y vueltas (transcribir, buscar, agendar, responder): con todo corriendo a la vez puede pasar de 5 s
  await expect(page.getByText('Listo, agendado para mañana a las 10.')).toBeVisible({ timeout: 15000 });
  expect(toques).toBeLessThanOrEqual(3);
});

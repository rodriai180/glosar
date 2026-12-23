// Corre todos los controles y muestra solo lo que falla. El detalle completo queda en .verificar/.
// Uso: npm run verificar            todos los pasos
//      npm run verificar -- tests   solo uno, mientras se desarrolla
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

// Comandos de Glosar. Sin lint: no hay uno configurado (ver docs/plan/ESTADO.md). Orden: de más rápido a más lento.
const PASOS = {
  tests: 'npx ng test --watch=false',
  build: 'npx ng build',
  emu: 'npm run test:emu',
  // Emuladores propios con los datos de scripts/seed.mjs; Playwright levanta ng serve (playwright.config.ts)
  ux: 'npx firebase emulators:exec --only auth,firestore "node scripts/seed.mjs --con-frase && npx playwright test --reporter=line"',
};
const LINEAS = 60;

const elegido = process.argv[2];
if (elegido && !PASOS[elegido]) {
  console.log(`No existe el paso "${elegido}". Hay: ${Object.keys(PASOS).join(', ')}`);
  process.exit(1);
}
mkdirSync('.verificar', { recursive: true });
for (const [nombre, comando] of Object.entries(PASOS)) {
  if (elegido && nombre !== elegido) continue;
  const inicio = Date.now();
  const r = spawnSync(comando, { shell: true, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, CI: '1', NO_COLOR: '1', FORCE_COLOR: '0' } });
  const salida = `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  writeFileSync(`.verificar/${nombre}.log`, salida);
  const segundos = Math.round((Date.now() - inicio) / 1000);
  if (r.status !== 0) {
    const lineas = salida.split(/\r?\n/).filter((l) => l.trim() && !/^\s+at .*node_modules/.test(l));
    console.log(`FALLA ${nombre} (${segundos} s)\n${lineas.slice(-LINEAS).join('\n')}`);
    if (lineas.length > LINEAS) console.log(`(últimas ${LINEAS} de ${lineas.length} líneas; completo en .verificar/${nombre}.log)`);
    process.exit(1);
  }
  console.log(`OK ${nombre} (${segundos} s)`);
}

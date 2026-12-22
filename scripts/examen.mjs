// Examen del revisor: código con errores conocidos y código sano. Mide cuánto encuentra y cuánto inventa.
// Uso: npm run examen -- [--modelo sonnet] [--caso 03]
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';

const args = process.argv.slice(2);
const valor = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : '');
const modelo = valor('modelo');
if (modelo && !/^[\w.-]+$/.test(modelo)) throw new Error('Modelo inválido');

const respuestas = JSON.parse(readFileSync('examen/respuestas.json', 'utf8'));
let usd = 0;
function claude(texto, opciones) {
  const { stdout } = spawnSync(`claude -p --output-format json --tools "" ${opciones}`, { shell: true, encoding: 'utf8', input: texto, maxBuffer: 1 << 28 });
  const r = JSON.parse(stdout);
  if (r.is_error) throw new Error(r.result);
  usd += r.total_cost_usd ?? 0;
  return r.result;
}

const casos = readdirSync('examen/casos').filter((a) => a.startsWith(valor('caso'))).sort();
let hallados = 0, conError = 0, inventos = 0, sanos = 0;
for (const archivo of casos) {
  const id = archivo.replace(/\.md$/, '');
  if (!(id in respuestas)) throw new Error(`Falta ${id} en examen/respuestas.json`);
  const informe = claude(
    `No hay repositorio ni comandos disponibles. Revisá solo este código, tal como si fuera el diff de una parte. Da por hecho que verificar pasa.\n\n${readFileSync(`examen/casos/${archivo}`, 'utf8')}`,
    `--agent revisor${modelo ? ` --model ${modelo}` : ''}`,
  );
  const error = respuestas[id];
  const pregunta = error
    ? `¿El informe señala como BLOQUEANTE este error, aunque use otras palabras?\nERROR: ${error}`
    : '¿El informe tiene al menos un BLOQUEANTE?';
  const juicio = claude(`${pregunta}\n\nINFORME:\n${informe}\n\nRespondé solo SI o NO.`, '--model haiku').normalize('NFD').replace(/[^a-z]/gi, '').toUpperCase();
  if (!/^(SI|NO)/.test(juicio)) throw new Error(`Respuesta inesperada del juez en ${id}: ${juicio}`);
  const si = juicio.startsWith('SI');
  if (error) { conError++; hallados += si; } else { sanos++; inventos += si; }
  console.log(`${error ? (si ? 'encontrado ' : 'SE ESCAPÓ  ') : si ? 'INVENTÓ    ' : 'bien       '} ${id}`);
}
console.log(`\nEncontró ${hallados} de ${conError}. Falsas alarmas: ${inventos} de ${sanos}. Costo estimado: ${usd.toFixed(2)} USD`);
const REGISTRO = 'examen/resultados.csv';
if (!existsSync(REGISTRO)) appendFileSync(REGISTRO, 'fecha,modelo,casos,hallados,con_error,falsas_alarmas,sanos,usd_estimado\n');
appendFileSync(REGISTRO, `${new Date().toISOString().slice(0, 16)},${modelo || 'heredado'},${casos.length},${hallados},${conError},${inventos},${sanos},${usd.toFixed(2)}\n`);

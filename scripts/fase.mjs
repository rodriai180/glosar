// Loop de una fase: una sesión nueva de Claude Code por vuelta, una parte por vez.
// Uso: npm run fase -- docs/plan/PLAN_MVP.md [--intentos 3] [--usd 10] [--modelo sonnet] [--ver]
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const [plan, ...resto] = process.argv.slice(2);
const opcion = (nombre, defecto) => {
  const i = resto.indexOf(`--${nombre}`);
  return i < 0 ? defecto : Number(resto[i + 1]);
};
const METRICAS = 'docs/plan/metricas.csv';
const FRENO = 'docs/plan/FRENO.md';
const intentos = opcion('intentos', 3);
const usd = opcion('usd', 0); // tope estimado por vuelta; 0 = sin tope

const modelo = resto.includes('--modelo') ? resto[resto.indexOf('--modelo') + 1] : '';

const salir = (mensaje, codigo = 1) => {
  console.log(`\n${mensaje}`);
  process.exit(codigo);
};
// Un solo string con shell: así funciona igual con claude.cmd en Windows.
const correr = (comando, captura = false) =>
  spawnSync(comando, { shell: true, encoding: 'utf8', maxBuffer: 1 << 28, stdio: captura ? ['ignore', 'pipe', 'inherit'] : 'inherit' });

function partes() {
  const lista = [];
  for (const linea of readFileSync(plan, 'utf8').split(/\r?\n/)) {
    const titulo = linea.match(/^## Parte (\d+): (.+)/);
    if (titulo) lista.push({ n: titulo[1], titulo: titulo[2], casillas: 0, abiertas: 0 });
    else if (linea.startsWith('## ')) lista.push({ n: null });
    const parte = lista.at(-1);
    if (!parte?.n) continue;
    const casilla = linea.match(/^\s*- \[( |x)\] (.*)/i);
    if (!casilla || casilla[2].startsWith('(humano)')) continue;
    parte.casillas++;
    if (casilla[1] === ' ') parte.abiertas++;
  }
  return lista.filter((p) => p.n);
}
// Sigue frenado hasta que FRENO.md tenga algo escrito después de "RESPUESTA:".
const frenado = () => existsSync(FRENO) && !/^RESPUESTA:[ \t]*\S/m.test(readFileSync(FRENO, 'utf8'));
function anotar(parte, vuelta, resultado, r = {}) {
  if (!existsSync(METRICAS)) appendFileSync(METRICAS, 'fecha,plan,parte,vuelta,resultado,minutos,turnos,usd_estimado,tokens_nuevos,tokens_cache,tokens_salida\n');
  const u = r.usage ?? {};
  const fila = [
    new Date().toISOString().slice(0, 16), plan, parte, vuelta, resultado,
    ((r.duration_ms ?? 0) / 60000).toFixed(1), r.num_turns ?? '', (r.total_cost_usd ?? 0).toFixed(2),
    (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), u.cache_read_input_tokens ?? 0, u.output_tokens ?? 0,
  ];
  appendFileSync(METRICAS, `${fila.join(',')}\n`);
}
const limpio = () => correr(`git status --porcelain -- . ":(exclude)${METRICAS}"`, true).stdout.trim() === '';

if (!plan || !/^[\w./\\-]+\.md$/.test(plan) || !existsSync(plan)) salir('Falta el plan. Ej.: npm run fase -- docs/plan/PLAN_MVP.md');
if (modelo !== '' && !/^[\w.-]+$/.test(modelo ?? '')) salir('--modelo lleva un nombre. Ej.: --modelo sonnet');
if (!Number.isInteger(intentos) || intentos < 1 || !(usd >= 0)) salir('--intentos y --usd llevan un número.');

if (resto.includes('--ver')) {
  for (const p of partes()) console.log(`${p.casillas && !p.abiertas ? 'hecha    ' : 'pendiente'}  ${p.n}. ${p.titulo}`);
  process.exit(0);
}

const rama = correr('git branch --show-current', true).stdout.trim();
if (!rama || rama === 'main' || rama === 'master') salir('Pasate a una rama de trabajo antes de correr el loop.');
if (frenado()) salir(`Hay una decisión pendiente en ${FRENO}. Escribí tu decisión después de "RESPUESTA:".`);
if (!limpio()) salir('Hay cambios sin commit. Guardalos antes de empezar.');

let anterior = null;
let vuelta = 0;
for (;;) {
  const parte = partes().find((p) => p.abiertas || !p.casillas);
  if (!parte) salir(`Fase completa. Seguí con: /cerrar-fase ${plan}`, 0);
  if (!parte.casillas) salir(`La parte ${parte.n} no tiene casillas. Completá el plan.`);
  if (parte.titulo.includes('[con el usuario]')) salir(`Te toca: parte ${parte.n}, ${parte.titulo}\nHacela con: /hacer-parte ${plan} ${parte.n}`, 0);

  vuelta = parte.n === anterior ? vuelta + 1 : 1;
  anterior = parte.n;
  if (vuelta > intentos) salir(`La parte ${parte.n} no cerró en ${intentos} vueltas. Revisala a mano.`);
  console.log(`\nParte ${parte.n}: ${parte.titulo} (vuelta ${vuelta} de ${intentos})`);

  const tope = usd ? ` --max-budget-usd ${usd}` : '';
  const conModelo = modelo ? ` --model ${modelo}` : '';
  const { stdout } = correr(`claude -p "/hacer-parte ${plan} ${parte.n}" --permission-mode auto --permission-prompts none --output-format json${tope}${conModelo}`, true);
  let respuesta;
  try {
    respuesta = JSON.parse(stdout);
  } catch {
    anotar(parte.n, vuelta, 'error');
    salir('Claude Code no devolvió una respuesta válida. Revisá la sesión y volvé a correr.');
  }
  console.log(respuesta.result ?? '');
  const anota = (resultado) => anotar(parte.n, vuelta, resultado, respuesta);
  if (frenado()) {
    anota('freno');
    salir(`Frenó para consultarte. Respondé en ${FRENO}, después de "RESPUESTA:", y volvé a correr.`);
  }
  if (respuesta.is_error) {
    anota('error');
    salir('Claude Code terminó con error (sesión, límite de uso o tope de gasto).');
  }

  // El loop no le cree al agente: comprueba la parte por su cuenta.
  const actual = partes().find((p) => p.n === parte.n);
  if (!actual || actual.abiertas) {
    anota('sin cerrar');
    continue;
  }
  if (!limpio()) {
    anota('sin commit');
    salir(`La parte ${parte.n} figura cerrada, pero hay cambios sin commit.`);
  }
  if (correr('npm run verificar').status !== 0) {
    anota('cierre falso');
    salir(`La parte ${parte.n} figura cerrada, pero "npm run verificar" falla.`);
  }
  anota('cerrada');
}

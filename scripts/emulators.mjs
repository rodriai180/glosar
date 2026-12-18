// Inicia la Emulator Suite y guarda los datos locales en .emulator-data al salir
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const firebase = createRequire(import.meta.url).resolve('firebase-tools/lib/bin/firebase.js');
const dataDir = '.emulator-data';
const args = ['emulators:start', `--export-on-exit=${dataDir}`];
if (existsSync(dataDir)) args.push(`--import=${dataDir}`);

// Ctrl+C también llega a Firebase: esperar a que termine de exportar en lugar de salir antes
process.on('SIGINT', () => {});
spawn(process.execPath, [firebase, ...args], { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0));

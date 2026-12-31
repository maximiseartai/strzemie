// Uruchamia Strzemię jednym poleceniem.
//   npm start      buduje interfejs, jeśli trzeba, i podaje całość z jednego adresu
//   npm run dev    serwer i interfejs z przeładowaniem na żywo
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, globSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const katalog = resolve(import.meta.dirname, '..');
const dev = process.argv.includes('--dev');
const opcje = { cwd: katalog, stdio: 'inherit' };

if (!existsSync(resolve(katalog, 'node_modules'))) spawnSync('npm', ['install', '--no-audit', '--no-fund'], opcje);
if (!dev && wymagaBudowy()) {
  const { status } = spawnSync('npm', ['run', 'build'], opcje);
  if (status !== 0) process.exit(status ?? 1);
}

const procesy = dev
  ? [spawn('npm', ['run', 'dev', '-w', '@strzemie/serwer'], opcje), spawn('npm', ['run', 'dev', '-w', '@strzemie/web'], opcje)]
  : [spawn('npm', ['run', 'start', '-w', '@strzemie/serwer'], opcje)];

// Gdy jeden proces padnie, drugi nie ma sensu działać dalej.
for (const p of procesy) {
  p.on('exit', (kod) => {
    for (const inny of procesy) if (inny !== p) inny.kill('SIGTERM');
    process.exitCode = kod ?? 0;
  });
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => procesy.forEach((p) => p.kill(s)));

function wymagaBudowy() {
  const wyniki = ['aplikacja/web/dist/index.html', 'aplikacja/serwer/dist/agent.mjs'].map((w) => resolve(katalog, w));
  if (!wyniki.every((w) => existsSync(w))) return true;
  const zbudowano = Math.min(...wyniki.map((w) => statSync(w).mtimeMs));
  const zrodla = globSync(['aplikacja/web/{src/**/*,index.html,vite.config.ts}', 'aplikacja/serwer/{src/**/*,vite.config.ts}', 'pakiety/*/src/**/*', 'package-lock.json'], { cwd: katalog });
  return zrodla.some((z) => statSync(resolve(katalog, z)).mtimeMs > zbudowano);
}

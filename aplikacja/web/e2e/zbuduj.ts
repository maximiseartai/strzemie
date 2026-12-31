import { exec, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'vite';

import { REPO, SERWER_TESTOW } from './sciezki.ts';

const ZRODLO_SERWERA = resolve(REPO, 'aplikacja/serwer/src/main.ts');

const wStronie = (polecenie: string) => promisify(exec)(`npm run ${polecenie}`, { cwd: REPO });

async function zlozSerwer(): Promise<void> {
  const watekZeZrodel = {
    name: 'strzemie-watek-ze-zrodel',
    transform: (kod: string, plik: string) => kod.replace("new URL('./robotnik.ts', import.meta.url)", `new URL('${pathToFileURL(resolve(dirname(plik), 'robotnik.ts')).href}')`),
  };

  await build({
    configFile: false,
    root: REPO,
    logLevel: 'warn',
    plugins: [watekZeZrodel],
    ssr: { noExternal: true },
    build: { ssr: ZRODLO_SERWERA, outDir: dirname(SERWER_TESTOW), target: 'node24', rolldownOptions: { output: { entryFileNames: 'serwer.mjs', codeSplitting: false } } },
  });
}

async function serwerZeZrodelWstaje(): Promise<void> {
  const katalog = await mkdtemp(join(tmpdir(), 'strzemie-e2e-'));
  const proces = spawn(process.execPath, ['--import', 'tsx', ZRODLO_SERWERA], { cwd: REPO, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, STRZEMIE_BAZA: join(katalog, 'baza.db'), STRZEMIE_PORT: '0' } });
  const koniec = once(proces, 'exit');

  const wstal = await Promise.race([once(proces.stdout, 'data').then(() => true), koniec.then(() => false)]);
  proces.kill('SIGKILL');
  await koniec;
  await rm(katalog, { recursive: true, force: true });

  if (!wstal) throw new Error('Serwer uruchomiony ze źródeł, tak jak w npm start, nie wstał.');
}

export default async function zbuduj(): Promise<void> {
  await Promise.all([wStronie('build'), wStronie('build:strona'), zlozSerwer(), serwerZeZrodelWstaje()]);
}

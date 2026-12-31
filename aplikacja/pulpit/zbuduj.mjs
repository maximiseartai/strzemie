/** Składa kod aplikacji i zbudowaną stronę w katalogu `dist`. Wszystko jest w środku, więc paczka nie ma `node_modules`. */
import { cpSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const tu = import.meta.dirname;
const repo = resolve(tu, '../..');
const wynik = resolve(tu, 'dist');
const { STRZEMIE_AKTUALIZACJE: aktualizacje = null } = process.env;

const { status } = spawnSync('npm', ['run', 'build'], { cwd: repo, stdio: 'inherit', shell: process.platform === 'win32' });
if (status !== 0) process.exit(status ?? 1);

rmSync(wynik, { recursive: true, force: true });

/** Zestaw belek liczy się w wątkach, a wątek to osobny plik. W źródłach ma końcówkę .ts, a w paczce .mjs. */
const watki = {
  name: 'watki',
  setup: (b) => {
    for (const { plik, watek } of [{ plik: 'generuj', watek: 'robotnik' }, { plik: 'wykonawca-w-watku', watek: 'watek' }]) {
      b.onLoad({ filter: new RegExp(`[\\\\/](?:zestaw|serwer)[\\\\/]src[\\\\/](?:agent[\\\\/])?${plik}\\.ts$`) }, ({ path }) => {
        const zrodlo = readFileSync(path, 'utf8');

        if (!zrodlo.includes(`'./${watek}.ts'`)) throw new Error(`${plik}.ts uruchamia wątek inaczej niż dotąd. Popraw zbuduj.mjs.`);

        return { contents: zrodlo.replace(`'./${watek}.ts'`, `'./${watek}.mjs'`), loader: 'ts' };
      });
    }
  },
};

const wspolne = {
  bundle: true, platform: 'node', target: 'node24', minify: true, sourcemap: false, legalComments: 'none', outdir: wynik, external: ['electron'], logLevel: 'warning',
  define: { ADRES_AKTUALIZACJI: JSON.stringify(aktualizacje) },
};
await Promise.all([
  build({
    ...wspolne, format: 'esm', outExtension: { '.js': '.mjs' }, plugins: [watki],
    entryPoints: { main: resolve(tu, 'src/main.ts'), 'proces-serwera': resolve(tu, 'src/proces-serwera.ts'), robotnik: resolve(repo, 'pakiety/zestaw/src/robotnik.ts'), watek: resolve(repo, 'aplikacja/serwer/src/agent/watek.ts') },
    // Biblioteki w starym zapisie pytają o `require`, którego moduł ESM nie ma.
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  }),
  // Piaskownica i tryb Node przyjmują tylko stary zapis modułów.
  build({ ...wspolne, format: 'cjs', outExtension: { '.js': '.cjs' }, entryPoints: { preload: resolve(tu, 'src/preload.ts'), polaczenie: resolve(tu, 'src/polaczenie.ts'), agent: resolve(repo, 'aplikacja/serwer/src/agent/stdio.ts') } }),
]);

// Chromium czyta woff2, więc dwa starsze zapisy tych samych krojów byłyby tylko ciężarem.
cpSync(resolve(repo, 'aplikacja/web/dist'), resolve(wynik, 'strona'), { recursive: true, filter: (p) => !/\.(?:ttf|woff)$/.test(p) });

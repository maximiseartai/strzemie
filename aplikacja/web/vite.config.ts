import { createHash } from 'node:crypto';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { leniweModuly } from './leniwe.ts';

/** Z czego wolno korzystać stronie: tylko z własnych plików. Stoi w samej stronie, bo zwykły hosting plików nie zawsze pozwala ustawić nagłówki. */
const POLITYKA = [
  "default-src 'none'",
  "script-src 'self'",
  // blob: to wątek, którego kod przyszedł razem z plikiem widoku (`?worker&inline`), więc działa też po zatrzymaniu serwera.
  "worker-src 'self' blob:",
  // Adres data: niczego nie wysyła, to dane wpisane w sam adres.
  "connect-src 'self' data:",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  // KaTeX i Base UI wstawiają style w treść strony.
  "style-src 'self' 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const polityka: Plugin = {
  name: 'strzemie-polityka',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLITYKA }, injectTo: 'head-prepend' }],
};

const jedenArkuszStylow: Plugin = {
  name: 'strzemie-jeden-arkusz-stylow',
  apply: 'build',
  writeBundle(_, pliki) {
    const arkusze = Object.keys(pliki).filter((p) => p.endsWith('.css'));

    if (arkusze.length !== 1) {
      this.error(`Strona ma ${arkusze.length} arkuszy stylów, a ma mieć jeden. Widok z osobnym arkuszem rysuje się przez chwilę bez stylów i stuknięcie trafia obok: ${arkusze.join(', ')}`);
    }
  },
};

/** Wpisuje do `sw.js` listę zbudowanych plików. Nowa treść któregokolwiek z nich to nowa wersja i nowe pobranie. */
const bezSieci: Plugin = {
  name: 'strzemie-bez-sieci',
  apply: 'build',
  writeBundle({ dir }) {
    const pliki = globSync('**/*.{html,js,css,woff2,svg}', { cwd: dir! }).sort();
    const skrot = createHash('sha256');
    for (const p of pliki) skrot.update(p).update(readFileSync(resolve(dir!, p)));
    const tresc = readFileSync(resolve(import.meta.dirname, 'sw.js'), 'utf8')
      .replace("'WERSJA'", `'${skrot.digest('hex').slice(0, 12)}'`)
      .replace("['PLIKI']", JSON.stringify(pliki.map((p) => (p === 'index.html' ? './' : p.replaceAll('\\', '/')))));
    writeFileSync(resolve(dir!, 'sw.js'), tresc);
  },
};

/** `--mode strona` buduje wersję, która działa z dowolnego katalogu na zwykłym hostingu plików i trzyma belki w przeglądarce. */
export default defineConfig(({ mode }) => {
  const strona = mode === 'strona';
  return {
    base: './',
    plugins: [react(), polityka, jedenArkuszStylow, leniweModuly, ...(strona ? [bezSieci] : [])],
    server: { port: 5310, strictPort: true, proxy: { '/api': 'http://127.0.0.1:4310' } },
    // Mały krój wklejony w CSS pobierałby się zawsze, także ten z literami, których na ekranie nie ma.
    build: { target: 'es2023', cssCodeSplit: false, chunkSizeWarningLimit: 1200, assetsInlineLimit: 0, ...(strona ? { outDir: 'dist-strona' } : {}) },
  };
});

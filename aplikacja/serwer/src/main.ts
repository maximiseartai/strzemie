/** Start serwera: API pod /api, a gdy istnieje zbudowany interfejs, także strona. */
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { utworzApi } from './api.ts';
import { otworzMagazyn } from './baza.ts';

const KATALOG = resolve(import.meta.dirname, '../../..');
const plikBazy = resolve(process.env.STRZEMIE_BAZA ?? resolve(KATALOG, 'dane-uzytkownika/strzemie.db'));
const port = Number(process.env.STRZEMIE_PORT ?? 4310);
const strona = resolve(KATALOG, 'aplikacja/web/dist');

mkdirSync(dirname(plikBazy), { recursive: true });
const magazyn = otworzMagazyn(plikBazy);
const app = new Hono().route('/api', utworzApi(magazyn));
if (existsSync(strona)) {
  app.use('*', serveStatic({ root: strona }));
  app.get('*', serveStatic({ root: strona, path: 'index.html' }));
}

const serwer = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, ({ port: p }) => {
  console.log(`Strzemię działa na http://localhost:${p}`);
});

for (const sygnal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sygnal, () => {
    serwer.close(() => {
      magazyn.zamknij();
      process.exit(0);
    });
  });
}

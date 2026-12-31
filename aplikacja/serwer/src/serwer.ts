/** Start serwera: API pod /api, a gdy podano zbudowany interfejs, także strona. Używa go `npm start` i aplikacja na komputer. */
import { createHash, timingSafeEqual } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { utworzApi } from './api.ts';
import type { Magazyn } from './baza.ts';
import { blad } from './granica.ts';

export interface OpcjeSerwera {
  /** 0 = wolny port wybiera system. */
  port: number;
  /** Katalog ze zbudowanym interfejsem. */
  strona?: string;
  /** Z tokenem serwer odpowiada tylko temu, kto go poda. Bez niego każdemu programowi na tym komputerze. */
  token?: string;
}

export interface Serwer {
  port: number;
  zamknij(): Promise<void>;
}

/** Odrzuca obietnicę, gdy nie da się zająć portu. */
export async function uruchomSerwer(magazyn: Magazyn, { port, strona, token }: OpcjeSerwera): Promise<Serwer> {
  const app = new Hono();
  if (token !== undefined) {
    const spodziewany = skrot(`Bearer ${token}`);
    app.use(async (c, dalej) => (timingSafeEqual(skrot(c.req.header('authorization') ?? ''), spodziewany) ? dalej() : blad(c, 401, 'Brakuje tokenu tej sesji Strzemienia.')));
  }
  app.route('/api', utworzApi(magazyn));
  if (strona !== undefined) {
    app.use('*', serveStatic({ root: strona }));
    app.get('*', serveStatic({ root: strona, path: 'index.html' }));
  }
  const serwer = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' });
  await new Promise<void>((gotowe, odrzuc) => serwer.once('listening', gotowe).once('error', odrzuc));
  return {
    port: (serwer.address() as AddressInfo).port,
    zamknij: () => new Promise((gotowe) => serwer.close(() => gotowe())),
  };
}

/** Skróty mają równą długość, więc porównanie nie zdradza, ile znaków się zgadza. */
const skrot = (tekst: string) => createHash('sha256').update(tekst).digest();

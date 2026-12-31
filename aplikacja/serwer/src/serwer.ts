/** Start serwera: API pod /api, a gdy podano zbudowany interfejs, także strona. Używa go `npm start` i aplikacja na komputer. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { z } from 'zod';
import type { OpcjeAgenta } from './agent/index.ts';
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
  agent?: OpcjeAgenta;
}

export interface Serwer {
  port: number;
  zamknij(): Promise<void>;
}

const BEZCZYNNE_CO_MS = 50;

const zZajete = z.object({ port: z.number() });

/** Odrzuca obietnicę, gdy nie da się zająć portu. */
export async function uruchomSerwer(magazyn: Magazyn, { port, strona, token, agent: opcjeAgenta }: OpcjeSerwera): Promise<Serwer> {
  const app = new Hono();
  const agent = opcjeAgenta && (await import('./agent/index.ts')).utworzAgenta(opcjeAgenta);

  if (agent) app.route('/', agent.dlaAgenta);

  if (token !== undefined) {
    const spodziewany = skrot(`Bearer ${token}`);
    app.use(async (c, dalej) => (timingSafeEqual(skrot(c.req.header('authorization') ?? ''), spodziewany) ? dalej() : blad(c, 401, 'Brakuje tokenu tej sesji Strzemienia.')));
  }

  if (agent) app.route('/api/agent', agent.dlaStrony);
  app.route('/api', utworzApi(magazyn));
  if (strona !== undefined) {
    app.use('*', serveStatic({ root: strona }));
    app.get('*', serveStatic({ root: strona, path: 'index.html' }));
  }
  const serwer = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' });
  await new Promise<void>((gotowe, odrzuc) => serwer.once('listening', gotowe).once('error', odrzuc));
  const zajety = zZajete.parse(serwer.address()).port;
  agent?.dziala(zajety);

  return {
    port: zajety,
    zamknij: () => {
      agent?.zamknij();

      return new Promise((gotowe) => {
        const zegar = setInterval(() => { if ('closeIdleConnections' in serwer) serwer.closeIdleConnections(); }, BEZCZYNNE_CO_MS);
        serwer.close(() => {
          clearInterval(zegar);
          gotowe();
        });
      });
    },
  };
}

/** Skróty mają równą długość, więc porównanie nie zdradza, ile znaków się zgadza. */
const skrot = (tekst: string) => createHash('sha256').update(tekst).digest();

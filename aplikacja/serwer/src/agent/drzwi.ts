import { createHash, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';

const NA_MINUTE = 120;

const LOKALNE = new Set(['127.0.0.1', 'localhost', '[::1]']);

const TOKEN = /^Bearer ([\w-]{20,100})$/;

const skrot = (t: string): Buffer => createHash('sha256').update(t).digest();

const lokalny = (c: Context): boolean => LOKALNE.has(new URL(c.req.url).hostname);

export function drzwiAgenta(token: () => string | null): MiddlewareHandler {
  let okres = { od: 0, ile: 0 };

  return async (c, dalej) => {
    const wazny = token();

    if (wazny === null) return c.text('Nie ma takiego adresu.', 404);

    if (c.req.header('origin') !== undefined) return c.text('Strony w przeglądarce nie mają tu dostępu.', 403);

    if (!lokalny(c)) return c.text('Serwer przyjmuje tylko połączenia z tego komputera.', 403);
    const podany = TOKEN.exec(c.req.header('authorization') ?? '')?.[1];

    if (podany === undefined || !timingSafeEqual(skrot(podany), skrot(wazny))) {
      return c.text('Brak ważnego tokenu. Skopiuj polecenie jeszcze raz ze strony Agent w Strzemieniu.', 401, { 'WWW-Authenticate': 'Bearer' });
    }

    const teraz = Date.now();

    if (teraz - okres.od > 60_000) okres = { od: teraz, ile: 0 };

    if (++okres.ile > NA_MINUTE) return c.text('Za dużo wywołań. Odczekaj minutę.', 429, { 'Retry-After': '60' });

    return dalej();
  };
}

export const tylkoWlasnaStrona: MiddlewareHandler = async (c, dalej) => {
  const zrodlo = c.req.header('sec-fetch-site');
  const origin = c.req.header('origin');
  const obca = (zrodlo !== undefined && zrodlo !== 'same-origin') || (origin !== undefined && URL.parse(origin)?.host !== c.req.header('host'));

  return obca || !lokalny(c) ? c.json({ blad: 'Tylko własna strona Strzemienia ma tu dostęp.' }, 403) : dalej();
};

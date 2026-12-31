/**
 * Adres `strzemie://app/`, pod którym okno widzi program. Jest stały, w przeciwieństwie do portu serwera, więc pamięć strony przetrwa zamknięcie.
 * Pliki idą prosto z paczki, a `/api` do serwera z tokenem, którego strona nigdy nie widzi.
 */
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { protocol } from 'electron';
import type { Polaczenie } from './serwer.ts';
import { kawalkami, noweWysylanie, type Wysylanie } from './wysylanie.ts';

export const SCHEMAT = 'strzemie';
const HOST = 'app';
export const ADRES = `${SCHEMAT}://${HOST}/`;
export const jestNasz = (url: string): boolean => url === ADRES || url.startsWith(`${ADRES}#`) || url.startsWith(`${ADRES}?`);

const RODZAJE: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
};
/** Tylko to, czego potrzebuje API. Reszta nagłówków strony serwera nie obchodzi, a jej `Origin` wyglądałby mu na obcą stronę. */
const PRZEKAZYWANE = ['accept', 'content-type', 'last-event-id'];

/** Trzeba zawołać, zanim Electron będzie gotowy. */
export function zglosSchemat(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: SCHEMAT, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
}

export function obsluzSchemat(strona: string, polaczenie: () => Promise<Polaczenie>): Pick<Wysylanie, 'wszystkoWyszlo'> {
  const wysylanie = noweWysylanie();

  protocol.handle(SCHEMAT, async (pytanie) => {
    const url = new URL(pytanie.url);

    if (url.host !== HOST) return new Response(null, { status: 404 });

    return wysylanie.sledzona(await (url.pathname.startsWith('/api/') ? doSerwera(pytanie, url, polaczenie) : plik(strona, url.pathname)));
  });

  return wysylanie;
}

async function doSerwera(pytanie: Request, url: URL, polaczenie: () => Promise<Polaczenie>): Promise<Response> {
  const naglowki = new Headers();
  for (const n of PRZEKAZYWANE) if (pytanie.headers.has(n)) naglowki.set(n, pytanie.headers.get(n)!);
  try {
    const { adres, token } = await polaczenie();
    naglowki.set('authorization', `Bearer ${token}`);
    const cialo = pytanie.body === null ? null : await pytanie.arrayBuffer();
    return await fetch(adres + url.pathname + url.search, { method: pytanie.method, headers: naglowki, body: cialo, signal: pytanie.signal });
  } catch {
    // Strona zna ten stan z wyłączonego serwera: mówi, że zapisu nie ma, i próbuje znowu.
    return Response.error();
  }
}

async function plik(strona: string, sciezka: string): Promise<Response> {
  const cel = resolve(strona, `.${decodeURIComponent(sciezka === '/' ? '/index.html' : sciezka)}`);
  const rodzaj = RODZAJE[extname(cel)];
  if (!cel.startsWith(strona + sep) || rodzaj === undefined) return new Response(null, { status: 404 });
  const tresc = await readFile(cel).catch(() => null);
  return tresc === null ? new Response(null, { status: 404 }) : new Response(kawalkami(tresc), { headers: { 'content-type': rodzaj, 'x-content-type-options': 'nosniff' } });
}

export const katalogStrony = (): string => join(import.meta.dirname, 'strona');

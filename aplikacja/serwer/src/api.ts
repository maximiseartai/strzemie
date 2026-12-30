/** Trasy HTTP. Tu kończy się świat zewnętrzny: wszystko, co wchodzi, przechodzi przez schemat. */
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { zProjekt } from '@strzemie/silnik';
import type { Magazyn } from './baza.ts';

const zZapis = z.object({ rewizja: z.number().int().positive(), projekt: zProjekt });
const zNowy = z.object({ projekt: zProjekt });

const LOKALNE_HOSTY = new Set(['localhost', '127.0.0.1', '[::1]']);

export function utworzApi(magazyn: Magazyn): Hono {
  const api = new Hono();

  // Serwer słucha tylko na tym komputerze. Sprawdzenie nagłówka Host zamyka drogę obcym stronom przez podmianę DNS.
  api.use(async (c, dalej) => {
    if (!LOKALNE_HOSTY.has(new URL(c.req.url).hostname)) return blad(c, 403, 'Serwer przyjmuje tylko połączenia z tego komputera.');
    return dalej();
  });
  api.use(bodyLimit({ maxSize: 1024 * 1024, onError: (c) => blad(c, 413, 'Projekt jest za duży. Limit to 1 MB.') }));
  api.onError((e, c) => {
    if (e instanceof BladDanych) return c.json({ blad: e.message, pola: e.pola }, 400);
    console.error(e);
    return blad(c, 500, 'Serwer nie wykonał polecenia. Szczegóły są w konsoli serwera.');
  });
  api.notFound((c) => blad(c, 404, 'Nie ma takiego adresu.'));

  api.get('/zdrowie', (c) => c.json({ ok: true }));

  api.get('/projekty', (c) => c.json(magazyn.lista()));
  api.post('/projekty', async (c) => c.json(magazyn.dodaj((await cialo(c, zNowy)).projekt), 201));
  api.get('/projekty/:id', (c) => {
    const wpis = magazyn.odczytaj(c.req.param('id'));
    return wpis ? c.json(wpis) : brakProjektu(c);
  });
  api.put('/projekty/:id', async (c) => {
    const { rewizja, projekt } = await cialo(c, zZapis);
    const wynik = magazyn.zapisz(c.req.param('id'), rewizja, projekt);
    switch (wynik.stan) {
      case 'zapisano': return c.json(wynik.wpis);
      case 'konflikt': return c.json({ blad: 'Projekt zmienił się w innym oknie.', aktualny: wynik.aktualny }, 409);
      case 'brak': return brakProjektu(c);
      default: return wynik satisfies never;
    }
  });
  api.delete('/projekty/:id', (c) => (magazyn.usun(c.req.param('id')) ? c.body(null, 204) : brakProjektu(c)));
  api.post('/projekty/:id/przywroc', (c) => (magazyn.przywroc(c.req.param('id')) ? c.body(null, 204) : brakProjektu(c)));

  return api;
}

class BladDanych extends Error {
  readonly pola: { sciezka: string; tresc: string }[];
  constructor(tresc: string, pola: { sciezka: string; tresc: string }[] = []) {
    super(tresc);
    this.pola = pola;
  }
}

async function cialo<S extends z.ZodType>(c: Context, schemat: S): Promise<z.infer<S>> {
  // Bez tego obca strona mogłaby wysłać formularz jako text/plain z pominięciem kontroli przeglądarki.
  if (!c.req.header('content-type')?.startsWith('application/json')) throw new BladDanych('Wyślij dane jako application/json.');
  const surowe: unknown = await c.req.json().catch(() => {
    throw new BladDanych('Treść nie jest poprawnym JSON.');
  });
  const wynik = schemat.safeParse(surowe);
  if (wynik.success) return wynik.data;
  throw new BladDanych('Dane projektu są niepoprawne.',
    wynik.error.issues.map((i) => ({ sciezka: i.path.join('.'), tresc: i.message })));
}

const blad = (c: Context, status: 403 | 404 | 413 | 500, tresc: string) => c.json({ blad: tresc }, status);
const brakProjektu = (c: Context) => blad(c, 404, 'Nie ma takiego projektu. Mógł zostać usunięty.');

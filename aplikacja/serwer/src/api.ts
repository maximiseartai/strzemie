/** Trasy HTTP. Tu kończy się świat zewnętrzny: wszystko, co wchodzi, przechodzi przez schemat. */
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { zPochodzenie } from '@strzemie/dokumenty';
import { wczytajTresc, type Magazyn, type WynikZapisu } from './baza.ts';
import { blad, BladDanych, cialo, odmowaPoCalejTresci } from './granica.ts';
import { trasyZestawow } from './zestawy.ts';
import { bladDoDziennika } from './dziennik.ts';

const zTresc = z.unknown().transform((v, ctx) => {
  try {
    return wczytajTresc(v);
  } catch (e) {
    const bledy = e instanceof z.ZodError ? e.issues.map((i) => ({ path: i.path, message: i.message })) : [{ path: [], message: e instanceof Error ? e.message : 'Nieznany błąd.' }];
    for (const b of bledy) ctx.addIssue({ code: 'custom', ...b });
    return z.NEVER;
  }
});
const zZapis = z.object({ rewizja: z.number().int().nonnegative(), projekt: zTresc, pochodzenie: zPochodzenie.optional() });
const zNowy = z.object({ projekt: zTresc, id: z.string().regex(/^[\w-]{16,64}$/).optional(), pochodzenie: zPochodzenie.optional() });

const LOKALNE_HOSTY = new Set(['localhost', '127.0.0.1', '[::1]']);

export function utworzApi(magazyn: Magazyn): Hono {
  const api = new Hono();

  api.use(odmowaPoCalejTresci);
  // Serwer słucha tylko na tym komputerze. Sprawdzenie nagłówka Host zamyka drogę obcym stronom przez podmianę DNS.
  api.use(async (c, dalej) => {
    if (!LOKALNE_HOSTY.has(new URL(c.req.url).hostname)) return blad(c, 403, 'Serwer przyjmuje tylko połączenia z tego komputera.');
    return dalej();
  });
  api.use(bodyLimit({ maxSize: 1024 * 1024, onError: (c) => blad(c, 413, 'Projekt jest za duży. Limit to 1 MB.') }));
  api.onError((e, c) => {
    if (e instanceof BladDanych) return c.json({ blad: e.message, pola: e.pola }, 400);
    bladDoDziennika(e);
    return blad(c, 500, 'Serwer nie wykonał polecenia. Szczegóły są w konsoli serwera.');
  });
  api.notFound((c) => blad(c, 404, 'Nie ma takiego adresu.'));

  api.get('/zdrowie', (c) => c.json({ ok: true }));

  api.get('/projekty', (c) => c.json(magazyn.lista()));
  api.post('/projekty', async (c) => {
    const { id, projekt, pochodzenie } = await cialo(c, zNowy);

    if (id === undefined) return c.json(magazyn.dodaj(projekt), 201);

    return poZapisie(c, magazyn.dodajRaz(id, projekt, pochodzenie), 201);
  });
  api.get('/projekty/:id', (c) => {
    const wpis = magazyn.odczytaj(c.req.param('id'));
    return wpis ? c.json(wpis) : brakProjektu(c);
  });
  api.put('/projekty/:id', async (c) => {
    const { rewizja, projekt, pochodzenie } = await cialo(c, zZapis);

    return poZapisie(c, magazyn.zapisz(c.req.param('id'), rewizja, projekt, pochodzenie), 200);
  });
  api.delete('/projekty/:id', (c) => (magazyn.usun(c.req.param('id')) ? c.body(null, 204) : brakProjektu(c)));
  api.post('/projekty/:id/przywroc', (c) => (magazyn.przywroc(c.req.param('id')) ? c.body(null, 204) : brakProjektu(c)));

  api.route('/zestawy', trasyZestawow(magazyn));

  return api;
}

function poZapisie(c: Context, wynik: WynikZapisu, status: 200 | 201) {
  switch (wynik.stan) {
    case 'zapisano': return c.json(wynik.wpis, status);
    case 'jestWNowszej': return c.json({ nowszy: wynik.aktualny });
    case 'konflikt': return c.json({ blad: 'Projekt zmienił się w innym oknie.', aktualny: wynik.aktualny }, 409);
    case 'brak': return brakProjektu(c);
    default: return wynik satisfies never;
  }
}

const brakProjektu = (c: Context) => blad(c, 404, 'Nie ma takiego projektu. Mógł zostać usunięty.');

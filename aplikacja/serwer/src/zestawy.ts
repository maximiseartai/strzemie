/** Trasy zestawów przykładów: losowanie belek, lista i pobieranie w trzech formatach. */
import { Hono } from 'hono';
import { z } from 'zod';
import { FORMATY, IDY_ZAKRESOW, type Format, type Zestaw } from '@strzemie/zestaw';
import { generujZestaw, WERSJA_SILNIKA } from '@strzemie/zestaw/node';
import type { Magazyn } from './baza.ts';
import { blad, cialo } from './granica.ts';

/** Tyle belek liczy się kilka sekund. Większy zestaw i tak nie zmieściłby się wygodnie w arkuszu. */
const NAJWIECEJ_BELEK = 3000;

const zZlecenie = z.strictObject({
  liczba: z.number().int().min(1).max(NAJWIECEJ_BELEK),
  ziarno: z.number().int().min(0).max(0xffffffff),
  zakres: z.enum(IDY_ZAKRESOW),
});
export type ZlecenieZestawu = z.infer<typeof zZlecenie>;

export function trasyZestawow(magazyn: Magazyn): Hono {
  const trasy = new Hono();
  // Liczą się wątki, a nie serwer, więc zapisy projektów w tym czasie działają. Kolejka pilnuje, żeby zestawy nie liczyły się naraz.
  let kolejka: Promise<unknown> = Promise.resolve();
  const poKolei = <T>(zadanie: () => Promise<T>): Promise<T> => {
    const wynik = kolejka.then(zadanie);
    kolejka = wynik.catch(() => {});
    return wynik;
  };

  trasy.get('/', (c) => c.json(magazyn.zestawy()));
  trasy.post('/', async (c) => {
    const zlecenie = await cialo(c, zZlecenie, 'Dane zestawu są niepoprawne.');
    const { nowy, wpis } = await poKolei(async () => {
      // To samo zlecenie dałoby ten sam plik, więc nie ma czego liczyć drugi raz.
      const { liczba, ziarno, zakres } = zlecenie;
      const gotowy = magazyn.zestawy().find((w) => w.liczba === liczba && w.ziarno === ziarno && w.zakres === zakres && w.silnik === WERSJA_SILNIKA);
      if (gotowy) return { nowy: false, wpis: gotowy };
      const zestaw = await generujZestaw({ zbior: 'wlasny', ziarno, czesci: [{ zakres, liczba }] });
      return { nowy: true, wpis: magazyn.dodajZestaw(zlecenie, zestaw) };
    });
    return c.json(wpis, nowy ? 201 : 200);
  });
  trasy.get('/:id/:format', (c) => {
    const format = c.req.param('format');
    if (!czyFormat(format)) return blad(c, 404, `Nie ma takiego formatu. Dostępne: ${Object.keys(FORMATY).join(', ')}.`);
    const wpis = magazyn.odczytajZestaw(c.req.param('id'));
    if (!wpis) return blad(c, 404, 'Nie ma takiego zestawu.');
    const { rozszerzenie, mime, zapisz } = FORMATY[format];
    return c.body(zapisz(wpis), 200, {
      'content-type': mime,
      'content-disposition': `attachment; filename="${nazwaPliku(wpis)}${rozszerzenie}"`,
    });
  });
  return trasy;
}

const czyFormat = (f: string): f is Format => Object.hasOwn(FORMATY, f);

const nazwaPliku = ({ losowanie, ziarno, rekordy }: Zestaw): string => `belki-${losowanie[0]!.zakres}-${rekordy.length}-ziarno-${ziarno}`;

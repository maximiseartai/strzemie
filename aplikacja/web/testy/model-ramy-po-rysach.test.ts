import type { PoprawkiRamy } from '@strzemie/edycja/rama-po-rysach';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, expect, it, vi } from 'vitest';

import { useUklad } from '../src/stan/uklad.ts';
import { naEkranie as poprawkiNaEkranie, useCzekaNaPoprawki, type UmowaPoprawek } from '../src/uklad/poprawki.ts';
import { numerPytania, opisStanu, ponumerowane, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { ramaZelbetowa } from './ramy-zelbetowe.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

it('rama po zarysowaniu: duża rama w tle chodzi tymi samymi drogami co model', async () => {
  const wzor = ramaZelbetowa({ naw: 2, kondygnacji: 4 });
  const watki = reczneWatki<UmowaPoprawek['pytanie'], UmowaPoprawek['odpowiedz']>();

  await przejdzDrogi('rama', (): Swiat => {
    useUklad.setState((s) => ({ sesja: s.sesja + 1 }));
    const ramy = ponumerowane((): Uklad => ({ ...wzor }));
    const odpowiedzi = ponumerowane((): PoprawkiRamy => ({ naPretach: new Map([['R1.1', { kawalki: [], stacjeM: new Float64Array(), rysowanie: new Float64Array(), odObciazen: [], odSkurczu: new Map() }]]), zmianaPoLatach: null, skurczPoLatach: null }));
    const strona = zamontuj((u: Uklad) => ({ czeka: useCzekaNaPoprawki(u), widac: poprawkiNaEkranie(u) }));
    let pytanie: number | null = null;

    const ekran = (): string => {
      const w = strona.widac();

      if (!w || w.widac.stan === 'brak') return 'liczy';
      expect(w.czeka).toBe(w.widac.stan === 'poprzednie');

      return w.widac.poprawki.naPretach.size === 0 ? `nieudane ${pytanie}` : `liczba ${numerPytania(odpowiedzi, w.widac.poprawki)}`;
    };

    const oddaj = (): void => watki.liczacy().oddaj(({ u }) => pytanieNr(odpowiedzi, numerPytania(ramy, u)));

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(pytanieNr(ramy, q));
      },
      PrzychodziCalosc: () => naEkranie(oddaj),
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map(({ u }) => numerPytania(ramy, u)).join(', ')),
      posprzataj: () => {
        while (watki.czekaja().length > 0) naEkranie(oddaj);
        strona.odmontuj();
      },
    };
  });
});

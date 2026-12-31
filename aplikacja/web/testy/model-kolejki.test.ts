import { afterEach, it, vi } from 'vitest';

import { kolejkaWatku, useWynikZWatku } from '../src/stan/kolejka-watku.ts';
import { opisStanu, przejdzDrogi, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('suwak: wspólna kolejka i jej hak chodzą tymi samymi drogami co model', async () => {
  await przejdzDrogi('wspolna', (): Swiat => {
    const watki = reczneWatki<number, number>();
    const kolejka = kolejkaWatku<number, number>(() => new Worker(''));
    kolejka.rozgrzej();
    let pytanie: number | null = null;
    let strona = zamontuj((q: number) => useWynikZWatku(kolejka, q));

    const ekran = (): string => {
      const gotowe = strona.widac();

      if (!gotowe) return 'liczy';

      if (gotowe.wynik === null) return `nieudane ${gotowe.pytanie}`;

      return gotowe.wynik === gotowe.pytanie ? `liczba ${gotowe.wynik}` : `liczba ${gotowe.wynik} podpisana ${gotowe.pytanie}`;
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;

        return strona.zmien(q);
      },
      Odchodzisz: async () => {
        pytanie = null;
        strona.odmontuj();
        strona = zamontuj((q: number) => useWynikZWatku(kolejka, q));
      },
      PrzychodziWynik: () => naEkranie(() => watki.liczacy().oddaj((q) => q)),
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      KodSieNiePobiera: () => naEkranie(() => watki.ostatni().niePobierzKodu()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map((q) => `liczba ${q}`)),
      posprzataj: () => strona.odmontuj(),
    };
  });
});

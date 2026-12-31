import { afterEach, it, vi } from 'vitest';

import { kolejkaWatku, useWynikZWatku } from '../src/stan/kolejka-watku.ts';
import { opisStanu, przejdzDrogi, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

interface UmowaSuwaka {
  readonly pytanie: number;
  readonly odpowiedz: number;
}

it('suwak: wspólna kolejka i jej hak chodzą tymi samymi drogami co model', async () => {
  await przejdzDrogi('suwak', (): Swiat => {
    const watki = reczneWatki<number, number>();
    const kolejka = kolejkaWatku<UmowaSuwaka>(() => new Worker(''));
    kolejka.rozgrzej();
    let pytanie: number | null = null;
    const nowaStrona = () => zamontuj((q: number) => useWynikZWatku(kolejka, q));
    let strona = nowaStrona();

    const ekran = (): string => {
      const gotowe = strona.widac();

      if (!gotowe) return 'liczy';

      if (gotowe.stan === 'nieudane') return `nieudane ${gotowe.pytanie}`;

      return gotowe.wynik === gotowe.pytanie ? `liczba ${gotowe.wynik}` : `liczba ${gotowe.wynik} podpisana ${gotowe.pytanie}`;
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(q);
      },
      Odchodzisz: () => {
        pytanie = null;
        strona.odmontuj();
        strona = nowaStrona();
      },
      PrzychodziCalosc: () => naEkranie(() => watki.liczacy().oddaj((q) => q)),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      KodSieNiePobiera: () => naEkranie(() => watki.ostatni().niePobierzKodu()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().join(', ')),
      posprzataj: () => strona.odmontuj(),
    };
  });
});

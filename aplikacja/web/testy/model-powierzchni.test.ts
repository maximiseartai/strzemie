import { plytaKwadratowa } from '@strzemie/edycja/powierzchnia-wzory';
import { licz, type Wynik, type Zlecenie } from '@strzemie/edycja/powierzchnia-wynik';
import type { NaSiatce, Plyta } from '@strzemie/powierzchnie';
import { afterEach, expect, it, vi } from 'vitest';

import type { Oddane, Praca } from '../src/powierzchnia/pracownik.ts';
import { SIATKI, useLiczenie, useSzczyt, useWynik } from '../src/powierzchnia/wynik.ts';
import { otworzPowierzchnie, zamknijPowierzchnie, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { numerPytania, opisStanu, ponumerowane, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

const zPrzypadkami = (p: Plyta, ile: number): Plyta => ({ ...p, przypadki: [...p.przypadki, ...Array.from({ length: ile }, (_, i) => ({ id: `d${i}`, nazwa: `Dodatkowy ${i}`, dzialanie: 'A' as const, ciezarWlasny: false }))] });

const INNY_DOKUMENT = 2;

const zlecenie = (powierzchnia: Plyta, wReku: boolean): Zlecenie => ({ powierzchnia, wReku, gestosc: 1, kratownica: false, kombinacje: null });

it('ściana i płyta: ekran chodzi tymi samymi drogami co model', async () => {
  const wzor = plytaKwadratowa();
  const plyty = new Map([[1, wzor], [INNY_DOKUMENT, zPrzypadkami(wzor, 4)], [3, { ...wzor, grubosc: 180 }]]);
  const [calosci, kawalki] = [false, true].map((wReku) => new Map([...plyty].map(([numer, p]): [number, Wynik] => [numer, licz(zlecenie(p, wReku))])));
  const watki = reczneWatki<Praca, Oddane>();

  const numerPracy = (praca: Praca): number => (praca.co === 'obraz' && praca.zlecenie.powierzchnia.praca === 'plyta' ? numerPytania(plyty, praca.zlecenie.powierzchnia) : expect.fail('to nie jest obraz płyty'));
  const wynikZ = (wyniki: ReadonlyMap<number, Wynik> | undefined, praca: Praca): Wynik => pytanieNr(wyniki ?? new Map<number, Wynik>(), numerPracy(praca));

  const ekran = (pytanie: number | null): string => {
    const { wynik, nieudany } = useWynik.getState();

    if (nieudany) return `nieudane ${pytanie}`;

    if (!wynik) return 'liczy';
    const kawalek = [...(kawalki ?? [])].find(([, w]) => w === wynik);

    return kawalek ? `kawalek ${kawalek[0]}` : `liczba ${numerPytania(calosci ?? new Map<number, Wynik>(), wynik)}`;
  };

  await przejdzDrogi('sciana', (): Swiat => {
    const strona = zamontuj(useLiczenie);
    strona.zmien(undefined);
    let pytanie: number | null = null;

    return {
      Zmieniasz: (q) => naEkranie(() => {
        const tenSamDokument = pytanie !== null && (pytanie === INNY_DOKUMENT) === (q === INNY_DOKUMENT);
        pytanie = q;

        if (tenSamDokument) zmienPowierzchnie(() => pytanieNr(plyty, q));
        else otworzPowierzchnie(pytanieNr(plyty, q));
      }),
      PrzychodziKawalek: () => naEkranie(() => watki.liczacy().oddajKawalek((praca) => ({ co: 'obraz', wynik: wynikZ(kawalki, praca), ms: 0 }))),
      PrzychodziCalosc: () => naEkranie(() => watki.liczacy().oddaj((praca) => ({ co: 'obraz', wynik: wynikZ(calosci, praca), ms: 0 }))),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(pytanie), watki.czekaja().map(numerPracy).join(', ')),
      posprzataj: async () => {
        strona.odmontuj();
        zamknijPowierzchnie();

        while (watki.czekaja().length > 0) watki.liczacy().skonczPoKawalku();
      },
    };
  });
});

it('szczyt pod siłą: trzy siatki chodzą tymi samymi drogami co model', async () => {
  const miejsce = { x: 3, y: 3 };
  const wzor = plytaKwadratowa();
  const plyty = new Map([[1, wzor], [2, { ...wzor, grubosc: 180 }]]);
  const kawalki = ponumerowane((): readonly NaSiatce[] => [{ stan: 'nieStoi' }]);
  const calosci = ponumerowane((): readonly NaSiatce[] => SIATKI.map(() => ({ stan: 'nieStoi' })));
  const watki = reczneWatki<Praca, Oddane>();
  const numerPracy = (praca: Praca): number => (praca.co === 'szczyt' && praca.powierzchnia.praca === 'plyta' ? numerPytania(plyty, praca.powierzchnia) : expect.fail('to nie jest szczyt'));

  const nowaStrona = () => zamontuj((p: Plyta) => useSzczyt(p, miejsce));

  await przejdzDrogi('szczyt', (): Swiat => {
    let strona = nowaStrona();
    let pytanie: number | null = null;

    const ekran = (): string => {
      const { wartosci, nieudane } = strona.widac() ?? { wartosci: [], nieudane: false };

      if (nieudane) return `nieudane ${pytanie}`;

      if (wartosci.length === 0) return 'liczy';
      const kawalek = [...kawalki].find(([, w]) => w === wartosci);

      return kawalek ? `kawalek ${kawalek[0]}` : `liczba ${numerPytania(calosci, wartosci)}`;
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(pytanieNr(plyty, q));
      },
      Odchodzisz: () => {
        pytanie = null;
        strona.odmontuj();
        strona = nowaStrona();
      },
      PrzychodziKawalek: () => naEkranie(() => watki.liczacy().oddajKawalek((praca) => ({ co: 'szczyt', wartosci: pytanieNr(kawalki, numerPracy(praca)) }))),
      PrzychodziCalosc: () => naEkranie(() => watki.liczacy().oddaj((praca) => ({ co: 'szczyt', wartosci: pytanieNr(calosci, numerPracy(praca)) }))),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map(numerPracy).join(', ')),
      posprzataj: () => strona.odmontuj(),
    };
  });
});

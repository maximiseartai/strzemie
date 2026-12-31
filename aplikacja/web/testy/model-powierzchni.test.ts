import { plytaKwadratowa } from '@strzemie/edycja/powierzchnia-wzory';
import { licz, type Wynik, type Zlecenie } from '@strzemie/edycja/powierzchnia-wynik';
import { mnoznikiTeraz, wartoscNaSiatce, type NaSiatce, type Plyta } from '@strzemie/powierzchnie';
import { afterEach, expect, it, vi } from 'vitest';

import type { Oddane, Praca } from '../src/powierzchnia/pracownik.ts';
import { SIATKI, useLiczenie, useSzczyt, useWynik } from '../src/powierzchnia/wynik.ts';
import { otworzPowierzchnie, zamknijPowierzchnie, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { numerPytania, opisStanu, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

const zPrzypadkami = (p: Plyta, ile: number): Plyta => ({ ...p, przypadki: [...p.przypadki, ...Array.from({ length: ile }, (_, i) => ({ id: `d${i}`, nazwa: `Dodatkowy ${i}`, dzialanie: 'A' as const, ciezarWlasny: false }))] });

const INNY_DOKUMENT = 2;

const zlecenie = (powierzchnia: Plyta, wReku: boolean): Zlecenie => ({ powierzchnia, wReku, gestosc: 1, kratownica: false, kombinacje: null });

const nrSiatki = (praca: Praca): number => (praca.co === 'szczyt' ? SIATKI.findIndex((gestosc) => gestosc === praca.gestosc) : expect.fail('to nie jest szczyt'));

it('ściana i płyta: ekran chodzi tymi samymi drogami co model', async () => {
  const wzor = plytaKwadratowa();
  const plyty = new Map([[1, wzor], [INNY_DOKUMENT, zPrzypadkami(wzor, 4)], [3, { ...wzor, grubosc: 180 }]]);
  const [calosci, kawalki] = [false, true].map((wReku) => new Map([...plyty].map(([numer, p]): [number, Wynik] => [numer, licz(zlecenie(p, wReku))])));
  const watki = reczneWatki<Praca, Oddane>();

  const numerPracy = (praca: Praca): number => (praca.co === 'obraz' && praca.zlecenie.powierzchnia.praca === 'plyta' ? numerPytania(plyty, praca.zlecenie.powierzchnia) : expect.fail('to nie jest obraz płyty'));
  const wynikZ = (wyniki: ReadonlyMap<number, Wynik> | undefined, praca: Praca): Wynik => pytanieNr(wyniki ?? new Map<number, Wynik>(), numerPracy(praca));
  const oddaj = (): void => watki.liczacy().oddaj((praca) => ({ co: 'obraz', wynik: wynikZ(calosci, praca), ms: 0 }));

  const ekran = (): string => {
    const { wynik } = useWynik.getState();

    if (!wynik) return 'liczy';
    const kawalek = [...(kawalki ?? [])].find(([, w]) => w === wynik);

    return kawalek ? `liczba ${kawalek[0]} i liczy` : `liczba ${numerPytania(calosci ?? new Map<number, Wynik>(), wynik)}`;
  };

  await przejdzDrogi('powierzchnia', (): Swiat => {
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
      PrzychodziKawalek: () => naEkranie(() => watki.liczacy().oddajKawalek((praca) => ({ co: 'obraz', wynik: wynikZ(kawalki, praca), ms: 0, dalej: true }))),
      PrzychodziWynik: () => naEkranie(oddaj),
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map((praca) => `liczba ${numerPracy(praca)}`)),
      posprzataj: async () => {
        strona.odmontuj();

        while (watki.czekaja().length > 0) oddaj();
        zamknijPowierzchnie();
      },
    };
  });
});

it('szczyt pod siłą: trzy siatki chodzą tymi samymi drogami co model', async () => {
  const miejsce = { x: 3, y: 3 };
  const wzor = plytaKwadratowa();
  const plyty = new Map([[1, wzor], [2, { ...wzor, podpory: [] }], [3, { ...wzor, grubosc: 180 }]]);
  const naSiatkach = new Map([...plyty].map(([numer, p]) => [numer, SIATKI.map((gestosc) => wartoscNaSiatce(p, mnoznikiTeraz(p), miejsce, gestosc))]));

  expect([...naSiatkach.values()].map((w) => w.map(({ stan }) => stan))).toEqual([Array(3).fill('policzona'), Array(3).fill('nieStoi'), Array(3).fill('policzona')]);

  const wartoscSiatki = (v: NaSiatce): number => (v.stan === 'policzona' ? [...naSiatkach.values()].map((w) => w.indexOf(v)).reduce((a, b) => Math.max(a, b)) + 1 : 0);

  await przejdzDrogi('szczyt', (): Swiat => {
    const watki = reczneWatki<Praca, Oddane>();
    const strona = zamontuj((p: Plyta) => useSzczyt(p, miejsce));
    let pytanie: number | null = null;

    return {
      Zmieniasz: (q) => {
        pytanie = q;

        return strona.zmien(pytanieNr(plyty, q));
      },
      PrzychodziSiatka: () => naEkranie(() => watki.liczacy().oddaj((praca) => ({ co: 'szczyt', wynik: pytanieNr(naSiatkach, pytanie ?? 0)[nrSiatki(praca)] ?? expect.fail('nie ma takiej siatki') }))),
      SiatkaSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, `siatki ${(strona.widac() ?? []).map(wartoscSiatki).join('')}`, watki.czekaja().map((praca) => `siatka ${nrSiatki(praca) + 1}`)),
      posprzataj: () => strona.odmontuj(),
    };
  });
});

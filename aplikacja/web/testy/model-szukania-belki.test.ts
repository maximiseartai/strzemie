import { analizuj, projektStartowy } from '@strzemie/silnik';
import type { Ocena, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { przejrzyj, type Przekroj } from '@strzemie/edycja/znajdz/siatka';
import { CENY_PRZYKLADOWE, punkty } from '@strzemie/edycja/znajdz/wybor';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import type { Porcja, WariantBelki, Zadanie } from '@strzemie/uproszczony';
import { afterEach, expect, it, vi } from 'vitest';

import { usePrzeglad, useUstalone, type DoUstalenia } from '../src/znajdz/praca.ts';
import { numerPytania, opisStanu, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, naEkraniePoObietnicach, zamontuj } from './zamontowany-hak.ts';

afterEach(() => vi.unstubAllGlobals());

const ILE_PORCJI = 3;

const PUSTE = { L: null, g: null, q: null, kategoria: null, otulina: null };

function naTrzyPorcje(L: number): Zlecenie {
  const projekt = projektStartowy();
  const z = zBelki(projekt, analizuj(projekt));
  const zlecenie = zloz(szukane({ ...PUSTE, L }, z), z, projekt, CENY_PRZYKLADOWE);

  return { ...zlecenie, zadanie: { ...zlecenie.zadanie, betony: [30], szerokosci: [400], wysokosci: [700, 750, 800] } };
}

const ZLECENIA: ReadonlyMap<number, Zlecenie> = new Map([4, 5, 6].map((L, i) => [i + 1, naTrzyPorcje(L)]));

const numerZadania = (zadanie: Zadanie): number => numerPytania(new Map([...ZLECENIA].map(([numer, z]) => [numer, z.zadanie])), zadanie);

it('przegląd belek: pula wątków chodzi tymi samymi drogami co model', async () => {
  vi.stubGlobal('navigator', { hardwareConcurrency: 3 });
  const watki = reczneWatki<{ zadanie: Zadanie; porcja: Porcja }, Przekroj[]>();
  const pochodzenie = new Map<Przekroj, number>();

  const policzone = new Map([...ZLECENIA].map(([numer, { zadanie }]) => [numer, Array.from({ length: ILE_PORCJI }, (_, od) => przejrzyj(zadanie, { od, do: od + 1 }))]));

  for (const [numer, porcje] of policzone) {
    for (const p of porcje.flat()) pochodzenie.set(p, numer);
  }

  const policz = ({ zadanie, porcja }: { zadanie: Zadanie; porcja: Porcja }): Przekroj[] => pytanieNr(policzone, numerZadania(zadanie))[porcja.od] ?? expect.fail('nie ma takiej porcji');

  const watek = (numer: number) => watki.wszystkie[numer - 1] ?? expect.fail(`nie ma wątku ${numer}`);

  await przejdzDrogi('przeglad', (): Swiat => {
    const strona = zamontuj(usePrzeglad);
    let pytanie: number | null = null;
    let porcji = 0;
    let ostatniSkonczony = 0;

    const wroci = (numer: number, jak: (w: ReturnType<typeof watek>) => void): void => naEkranie(() => {
      const [praca] = watek(numer).skrzynka;
      porcji += 1;

      if (praca && porcji % ILE_PORCJI === 0) ostatniSkonczony = numerZadania(praca.zadanie);
      jak(watek(numer));
    });

    const ekran = (): string => {
      const przeglad = strona.widac();

      if (przeglad === undefined) return 'liczy';

      if (przeglad === null) return `nieudane ${ostatniSkonczony}`;
      const numery = new Set(przeglad.przekroje.map((p) => pochodzenie.get(p)));
      const z = numerPytania(ZLECENIA, przeglad.zlecenie);

      return przeglad.przekroje.length === ILE_PORCJI && numery.size === 1 && numery.has(z) ? `liczba ${z}` : 'zlepek';
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;

        return strona.zmien(pytanieNr(ZLECENIA, q));
      },
      PrzychodziPorcja: (numer) => wroci(numer, (w) => w.oddaj(policz)),
      PorcjaSieWywraca: (numer) => wroci(numer, (w) => w.wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), [1, 2].map((numer) => {
        const praca = watki.wszystkie[numer - 1]?.skrzynka[0];

        return praca ? `${praca.porcja.od + 1}/${numerZadania(praca.zadanie)}` : '-';
      })),
      posprzataj: async () => {
        strona.odmontuj();

        while (watki.czekaja().length > 0) watki.liczacy().oddaj(policz);
      },
    };
  });
});

const DOBRA: Ocena = { przekroczone: [], najblizej: { nazwa: 'Zginanie', wytezenie: 0.9 }, stal: 100, koszt: 1000 };

it('wybór belki: ustalanie silnikiem chodzi tymi samymi drogami co model', async () => {
  const watki = reczneWatki<{ zlecenie: Zlecenie; warianty: readonly WariantBelki[] }, Ocena[]>();
  const oddaj = (): void => watki.liczacy().oddaj(({ warianty }) => warianty.map(() => DOBRA));

  await przejdzDrogi('wybor', (): Swiat => {
    const wybory = new Map([...ZLECENIA].map(([numer, zlecenie]): [number, DoUstalenia] => {
      const przekroje = przejrzyj(zlecenie.zadanie, { od: 0, do: 1 });

      return [numer, { przeglad: { zlecenie, przekroje, ms: 0 }, widoczne: punkty(przekroje, 'koszt'), kryterium: 'koszt', wskazany: null }];
    }));

    const strona = zamontuj(useUstalone);
    let pytanie: number | null = null;

    const ekran = (): string => {
      const ustalone = strona.widac();

      return ustalone ? `liczba ${numerPytania(new Map([...wybory].map(([numer, d]) => [numer, d.widoczne])), ustalone.widoczne)}` : 'liczy';
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;

        return strona.zmienPoObietnicach(pytanieNr(wybory, q));
      },
      PrzychodziWynik: () => naEkraniePoObietnicach(oddaj),
      LiczenieSieWywraca: () => naEkraniePoObietnicach(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map(({ zlecenie }) => `liczba ${numerPytania(ZLECENIA, zlecenie)}`)),
      posprzataj: async () => {
        while (watki.czekaja().length > 0) await naEkraniePoObietnicach(oddaj);
        strona.odmontuj();
      },
    };
  });
});

import { analizuj, projektStartowy } from '@strzemie/silnik';
import type { Ocena, Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { przejrzyj, type Przekroj } from '@strzemie/edycja/znajdz/siatka';
import { CENY_PRZYKLADOWE, punkty } from '@strzemie/edycja/znajdz/wybor';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import type { Porcja, Zadanie } from '@strzemie/uproszczony';
import { afterEach, expect, it, vi } from 'vitest';

import { usePrzeglad, useUstalone, type DoUstalenia, type UmowaSprawdzenia } from '../src/znajdz/praca.ts';
import { numerPytania, opisStanu, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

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

  const watek = (numer: number) => watki.zywe()[numer - 1] ?? expect.fail(`nie ma wątku ${numer}`);

  const wPuli = (): string => (watki.czekaja().length === 0 ? '' : watki.zywe().map(({ skrzynka: [praca] }) => (praca ? `${praca.porcja.od + 1}/${numerZadania(praca.zadanie)}` : '-')).join(', '));

  await przejdzDrogi('przeglad', (): Swiat => {
    let strona = zamontuj(usePrzeglad);
    let pytanie: number | null = null;

    const ekran = (): string => {
      const przeglad = strona.widac();

      if (przeglad === undefined) return 'liczy';

      if (przeglad === null) return `nieudane ${pytanie}`;
      const numery = new Set(przeglad.przekroje.map((p) => pochodzenie.get(p)));
      const z = numerPytania(ZLECENIA, przeglad.zlecenie);

      return przeglad.przekroje.length === ILE_PORCJI && numery.size === 1 && numery.has(z) ? `liczba ${z}` : 'zlepek';
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(pytanieNr(ZLECENIA, q));
      },
      Odchodzisz: () => {
        pytanie = null;
        strona.odmontuj();
        strona = zamontuj(usePrzeglad);
      },
      PrzychodziPorcja: (numer) => naEkranie(() => watek(numer).oddaj(policz)),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), wPuli()),
      posprzataj: () => {
        strona.odmontuj();

        while (watki.czekaja().length > 0) watki.liczacy().oddaj(policz);
      },
    };
  });
});

const DOBRA: Ocena = { przekroczone: [], najblizej: { nazwa: 'Zginanie', wytezenie: 0.9 }, stal: 100, koszt: 1000 };

it('wybór belki: ustalanie silnikiem chodzi tymi samymi drogami co model', async () => {
  const watki = reczneWatki<UmowaSprawdzenia['pytanie'], UmowaSprawdzenia['odpowiedz']>();
  const oddaj = (): void => naEkranie(() => watki.liczacy().oddaj(({ widoczne }) => widoczne.map((_, nr) => [nr, DOBRA] as const)));

  await przejdzDrogi('wybor', (): Swiat => {
    const wybory = new Map([...ZLECENIA].map(([numer, zlecenie]): [number, DoUstalenia] => {
      const przekroje = przejrzyj(zlecenie.zadanie, { od: 0, do: 1 });

      return [numer, { przeglad: { zlecenie, przekroje, ms: 0 }, widoczne: punkty(przekroje, 'koszt'), kryterium: 'koszt', wskazany: null }];
    }));

    let strona = zamontuj(useUstalone);
    let pytanie: number | null = null;

    const ekran = (): string => {
      const { ustalone, nieudany } = strona.widac() ?? { ustalone: null, nieudany: false };

      if (nieudany) return `nieudane ${pytanie}`;

      return ustalone ? `liczba ${numerPytania(ZLECENIA, ustalone.przeglad.zlecenie)}` : 'liczy';
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(pytanieNr(wybory, q));
      },
      Odchodzisz: () => {
        pytanie = null;
        strona.odmontuj();
        strona = zamontuj(useUstalone);
      },
      PrzychodziCalosc: oddaj,
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().wywrocSie()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map(({ zlecenie }) => numerPytania(ZLECENIA, zlecenie)).join(', ')),
      posprzataj: () => {
        strona.odmontuj();

        while (watki.czekaja().length > 0) oddaj();
      },
    };
  });
});

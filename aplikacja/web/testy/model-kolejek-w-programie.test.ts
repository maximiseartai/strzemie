import { nowyProjekt, projektStartowy, type Projekt } from '@strzemie/silnik';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { afterEach, expect, it, vi } from 'vitest';

import type { Badanie } from '../src/stan/liczydlo.ts';
import type { Wiadomosc, Zlecenie as Proba } from '../src/stan/zniszczenie.worker.ts';
import { licz, type Postep, type Zlecenie } from '../src/zadania/licz.ts';
import { numerPytania, opisStanu, ponumerowane, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const zMnoznikiem = (razy: number): Projekt => {
  const p = projektStartowy();

  return { ...p, obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * razy, q2: o.q2 * razy } : o)) };
};

interface PracownikProb {
  onmessage: ((zdarzenie: { data: Proba }) => void) | null;
  postMessage: (w: Wiadomosc) => void;
}

async function odpowiedziPracownika(belki: ReadonlyMap<number, Projekt>): Promise<ReadonlyMap<number, readonly Wiadomosc[]>> {
  const wyslane: Wiadomosc[] = [];
  const pracownik: PracownikProb = { onmessage: null, postMessage: (w) => void wyslane.push(w) };
  vi.stubGlobal('self', pracownik);
  await import('../src/stan/zniszczenie.worker.ts');

  return new Map([...belki].map(([numer, projekt]) => {
    wyslane.length = 0;
    pracownik.onmessage?.({ data: { co: 'proba', projekt, materialy: 'srednie', ruch: 'gdyPeka', nosnoscScinaniaRazy: 1 } });

    return [numer, [...wyslane]];
  }));
}

const opisBadania = ({ proba, ruch }: Badanie, zPamieci: boolean): readonly string[] => {
  if (!proba) return [zPamieci ? 'nieudaneZPamieci' : 'nieudane'];

  return ruch === null && proba.mnoznikGraniczny <= 1 ? ['liczba', 'i liczy'] : ['liczba'];
};

it('próby: liczydło chodzi tymi samymi drogami co model', async () => {
  const belki = new Map([[1, zMnoznikiem(0.1)], [2, zMnoznikiem(20)], [3, zMnoznikiem(0.2)]]);
  const odpowiedzi = await odpowiedziPracownika(belki);

  expect([...odpowiedzi.values()].map((w) => w.length)).toEqual([1, 2, 1]);
  vi.useFakeTimers();

  const odpowiedz = ({ projekt }: Proba, ktora: number): Wiadomosc => pytanieNr(odpowiedzi, numerPytania(belki, projekt)).at(ktora) ?? expect.fail('pracownik nie odpowiedział');

  await przejdzDrogi('proby', async (): Promise<Swiat> => {
    vi.resetModules();
    const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');
    const watki = reczneWatki<Proba, Wiadomosc>();
    const wyslane = (): Proba[] => watki.wszystkie.flatMap((w) => w.dostarczone);
    let pytanie: number | null = null;
    let ekran = 'liczy';

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        const przed = wyslane().length;
        const projekt = pytanieNr(belki, q);

        zbadaj('belka', projekt, 'srednie', 'gdyPeka', (badanie) => {
          if (pytanie !== q) return;
          const [slowo, ...reszta] = opisBadania(badanie, !wyslane().slice(przed).some((z) => z.projekt === projekt));
          ekran = [slowo, q, ...reszta].join(' ');
        });
      },
      PrzychodziKawalek: () => watki.liczacy().oddajKawalek((z) => odpowiedz(z, 0)),
      PrzychodziWynik: () => watki.liczacy().oddaj((z) => odpowiedz(z, -1)),
      LiczenieSieWywraca: () => watki.liczacy().wywrocSie(),
      KodSieNiePobiera: () => watki.ostatni().niePobierzKodu(),
      MijaCzas: () => void vi.advanceTimersByTime(NAJDLUZEJ_MS),
      widac: () => opisStanu(pytanie, ekran, watki.czekaja().map((z) => `liczba ${numerPytania(belki, z.projekt)}`)),
      posprzataj: () => undefined,
    };
  });
});

it('zadania: hak z wariantami chodzi tymi samymi drogami co model', async () => {
  const zlecenia = ponumerowane((ziarno): Zlecenie => ({ zadanie: noweZadanie(nowyProjekt(), ziarno), od: 1, ile: 1, podglad: false }));
  const postepy = new Map([...zlecenia].map(([numer, zlecenie]): [number, Postep] => [numer, [...licz(zlecenie)].at(-1) ?? expect.fail('nic nie policzono')]));

  await przejdzDrogi('zadania', async (): Promise<Swiat> => {
    vi.unstubAllGlobals();
    vi.resetModules();
    const { useWarianty } = await import('../src/zadania/useWarianty.ts');
    const watki = reczneWatki<{ nr: number; zlecenie: Zlecenie }, { nr: number; postep: Postep }>();
    const strona = zamontuj(useWarianty);
    let pytanie: number | null = null;

    const najnowsze = () => watki.wszystkie.flatMap((w) => w.skrzynka.slice(-1));

    const porzucStarsze = (): void => {
      for (const w of watki.wszystkie) w.skrzynka.splice(0, w.skrzynka.length - 1);
    };

    const ekran = (): string => {
      const liczone = strona.widac();

      return liczone?.postep ? `liczba ${numerPytania(zlecenia, liczone.zlecenie)}` : 'liczy';
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;

        return strona.zmien(pytanieNr(zlecenia, q));
      },
      PrzychodziWynik: () => {
        porzucStarsze();

        return naEkranie(() => watki.liczacy().oddaj(({ nr, zlecenie }) => ({ nr, postep: pytanieNr(postepy, numerPytania(zlecenia, zlecenie)) })));
      },
      LiczenieSieWywraca: () => {
        porzucStarsze();
        watki.liczacy().skrzynka.length = 0;
      },
      KodSieNiePobiera: () => naEkranie(() => watki.ostatni().niePobierzKodu()),
      widac: () => opisStanu(pytanie, ekran(), najnowsze().map(({ zlecenie }) => `liczba ${numerPytania(zlecenia, zlecenie)}`)),
      posprzataj: () => strona.odmontuj(),
    };
  });
});

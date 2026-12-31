import { nowyProjekt, projektStartowy, type Projekt } from '@strzemie/silnik';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { afterEach, expect, it, vi } from 'vitest';

import type { Badanie } from '../src/stan/liczydlo.ts';
import type { KawalekProby, Zlecenie as Proba } from '../src/stan/zniszczenie.worker.ts';
import { licz, type Postep, type Zlecenie } from '../src/zadania/licz.ts';
import { numerPytania, opisStanu, ponumerowane, przejdzDrogi, pytanieNr, type Swiat } from './drogi-modelu.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';
import { naEkranie, zamontuj } from './zamontowany-hak.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const zMnoznikiem = (razy: number): Projekt => {
  const p = projektStartowy();

  return { ...p, obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * razy, q2: o.q2 * razy } : o)) };
};

async function odpowiedziPracownika(belki: ReadonlyMap<number, Projekt>): Promise<ReadonlyMap<number, readonly KawalekProby[]>> {
  const { zlec, wyslane } = pracownikWTescie<Proba, KawalekProby>();
  await import('../src/stan/zniszczenie.worker.ts');
  const odpowiedzi = new Map<number, readonly KawalekProby[]>();

  for (const [numer, projekt] of belki) {
    wyslane.length = 0;
    zlec({ co: 'policz', pytanie: { co: 'proba', projekt, materialy: 'srednie', ruch: 'gdyPeka', nosnoscScinaniaRazy: 1 } });
    await vi.waitFor(() => expect(wyslane.at(-1)?.co).toBe('calosc'), { timeout: 10_000 });
    odpowiedzi.set(numer, wyslane.flatMap((w) => ('wynik' in w ? [w.wynik] : [])));
  }

  return odpowiedzi;
}

const opisBadania = ({ proba, ruch }: Badanie): string => {
  if (ruch === 'awaria') return 'nieudane';

  return ruch === null && proba !== null && proba.mnoznikGraniczny <= 1 ? 'kawalek' : 'liczba';
};

it('próby: liczydło chodzi tymi samymi drogami co model', async () => {
  const belki = new Map([[1, zMnoznikiem(0.1)], [2, zMnoznikiem(20)]]);
  const odpowiedzi = await odpowiedziPracownika(belki);

  expect([...odpowiedzi.values()].map((w) => w.map(({ co }) => co))).toEqual([['proba'], ['proba', 'ruch']]);
  vi.useFakeTimers();

  const odpowiedz = ({ projekt }: Proba, ktora: number): KawalekProby => pytanieNr(odpowiedzi, numerPytania(belki, projekt)).at(ktora) ?? expect.fail('pracownik nie odpowiedział');

  await przejdzDrogi('proby', async (): Promise<Swiat> => {
    vi.resetModules();
    const { NAJDLUZEJ_MS, zbadaj } = await import('../src/stan/liczydlo.ts');
    const watki = reczneWatki<Proba, KawalekProby>();
    let pytanie: number | null = null;
    let ekran = 'liczy';

    return {
      Zmieniasz: (q) => {
        pytanie = q;

        if (ekran.startsWith('nieudane')) ekran = 'liczy';

        zbadaj('belka', pytanieNr(belki, q), 'srednie', 'gdyPeka', (badanie) => { ekran = `${opisBadania(badanie)} ${q}`; });
      },
      PrzychodziKawalek: () => watki.liczacy().oddajKawalek((z) => odpowiedz(z, 0)),
      PrzychodziCalosc: () => watki.liczacy().oddaj((z) => odpowiedz(z, -1)),
      WatekUstepuje: () => watki.liczacy().skonczPoKawalku(),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => watki.liczacy().wywrocSie(),
      KodSieNiePobiera: () => watki.ostatni().niePobierzKodu(),
      MijaCzas: () => void vi.advanceTimersByTime(NAJDLUZEJ_MS),
      widac: () => opisStanu(pytanie, ekran, watki.czekaja().map((z) => numerPytania(belki, z.projekt)).join(', ')),
      posprzataj: () => void vi.clearAllTimers(),
    };
  });
});

it('zadania: hak z wariantami chodzi tymi samymi drogami co model', async () => {
  const zlecenia = ponumerowane((ziarno): Zlecenie => ({ zadanie: noweZadanie(nowyProjekt(), ziarno), od: 1, ile: 1, podglad: false }));
  const policzone = [...licz(pytanieNr(zlecenia, 1))].at(-1) ?? expect.fail('nic nie policzono');
  const kawalki = ponumerowane((): Postep => ({ ...policzone, klucz: null }));
  const calosci = ponumerowane((): Postep => ({ ...policzone }));

  await przejdzDrogi('zadania', async (): Promise<Swiat> => {
    vi.unstubAllGlobals();
    vi.resetModules();
    const { useWarianty } = await import('../src/zadania/useWarianty.ts');
    const watki = reczneWatki<Zlecenie, Postep>();
    let strona = zamontuj(useWarianty);
    let pytanie: number | null = null;

    const ekran = (): string => {
      const liczone = strona.widac();

      if (!liczone) return 'liczy';
      const z = numerPytania(zlecenia, liczone.zlecenie);

      if (!liczone.postep) return `nieudane ${z}`;

      return liczone.postep === pytanieNr(kawalki, z) ? `kawalek ${z}` : `liczba ${numerPytania(calosci, liczone.postep)}`;
    };

    return {
      Zmieniasz: (q) => {
        pytanie = q;
        strona.zmien(pytanieNr(zlecenia, q));
      },
      Odchodzisz: () => {
        pytanie = null;
        strona.odmontuj();
        strona = zamontuj(useWarianty);
      },
      PrzychodziKawalek: () => naEkranie(() => watki.liczacy().oddajKawalek((z) => pytanieNr(kawalki, numerPytania(zlecenia, z)))),
      PrzychodziCalosc: () => naEkranie(() => watki.liczacy().oddaj((z) => pytanieNr(calosci, numerPytania(zlecenia, z)))),
      WatekUstepuje: () => naEkranie(() => watki.liczacy().skonczPoKawalku()),
      WatekMilknie: () => undefined,
      LiczenieSieWywraca: () => naEkranie(() => watki.liczacy().zglosBlad()),
      KodSieNiePobiera: () => naEkranie(() => watki.ostatni().niePobierzKodu()),
      widac: () => opisStanu(pytanie, ekran(), watki.czekaja().map((z) => numerPytania(zlecenia, z)).join(', ')),
      posprzataj: () => strona.odmontuj(),
    };
  });
});

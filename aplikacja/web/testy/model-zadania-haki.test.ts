import * as obrona from '@strzemie/obrona';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { dalej, NIEZACZETA, odpowiedz, zadane, type Rozmowa } from '../src/obrona/rozmowa.ts';
import { useObrona, usePytania, wybierzElement, zmienRozmowe } from '../src/obrona/stan.ts';
import { licz, type Postep, type Zlecenie } from '../src/zadania/licz.ts';
import { usePonawiane } from '../src/zadania/usePonawiane.ts';
import { reczneWatki } from './reczny-watek.ts';
import { drogiModelu } from './symulacja/drogi-modelu.ts';
import { WERSJE } from './symulacja/okno-zadania.ts';
import { noweRamyNaObrone } from './symulacja/ramy-na-obrone.ts';
import { naEkraniePoObietnicach, zamontuj, type Zamontowany } from './zamontowany-hak.ts';

const { czesciPytan } = obrona;

function liczonaRaz<T>(policz: () => T): () => T {
  let wynik: { readonly gotowy: T } | null = null;

  return () => (wynik ??= { gotowy: policz() }).gotowy;
}

const policzoneCzesci = new Map<string, ReturnType<typeof czesciPytan>>();

const czesciPytanLiczoneRaz: typeof czesciPytan = (rama, bronione) => {
  const klucz = JSON.stringify([rama, bronione]);
  const czesci = policzoneCzesci.get(klucz) ?? czesciPytan(rama, bronione).map(liczonaRaz);
  policzoneCzesci.set(klucz, czesci);

  return czesci;
};

const zLiczenie = z.object({ belka: z.literal(['nie szuka', 'szuka', 'jest', 'nie udalo sie']) });

const zObrona = z.object({ rama: z.literal(['stoi', 'nie stoi']), element: z.literal([1, 2]), saPytania: z.boolean(), rozmowa: z.literal(['nie zaczeta', 'bez pytan', 'pyta', 'skonczona']) });

const drogi = (zakres: string) => drogiModelu().drogi.filter((d) => d.zakres === zakres).map((d, nr) => [nr + 1, d.kroki.map((k) => k.krok).join(' '), d] as const);

const nieznany = (krok: string): never => { throw new Error(`Test nie zna kroku ${krok}.`); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(obrona, 'czesciPytan').mockImplementation(czesciPytanLiczoneRaz);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ostatniPostep = (zlecenie: Zlecenie): Postep => [...licz(zlecenie)].at(-1) ?? expect.fail('liczenie nic nie oddało');

const widac = <P, W>(hak: Zamontowany<P, W>): W => hak.widac() ?? expect.fail('hak jeszcze nic nie oddał');

function belka(zlecenie: Zlecenie | null, { aktualne, nieudane }: ReturnType<typeof usePonawiane>): z.infer<typeof zLiczenie>['belka'] {
  if (zlecenie === null) return 'nie szuka';

  if (!aktualne) return 'szuka';

  return nieudane ? 'nie udalo sie' : 'jest';
}

it.each(drogi('liczenie'))('zakres „liczenie”, droga %i: %s', async (_nr, _kroki, { poczatek, kroki }) => {
  const watki = reczneWatki<Zlecenie, Postep>();
  let zlecenie: Zlecenie | null = null;
  let numer = 6;
  let stan = zLiczenie.parse(poczatek);
  const hak = zamontuj<Zlecenie | null, ReturnType<typeof usePonawiane>>(usePonawiane);
  await hak.zmienPoObietnicach(zlecenie);

  for (const { krok, zmiana } of kroki) {
    stan = zLiczenie.parse({ ...stan, ...zmiana });

    if (krok === 'LiczydloSzuka' && widac(hak).nieudane) await naEkraniePoObietnicach(widac(hak).ponow);
    else if (krok === 'LiczydloSzuka') {
      zlecenie = { zadanie: WERSJE[1], od: ++numer, ile: 1, podglad: false };
      await hak.zmienPoObietnicach(zlecenie);
    } else if (krok === 'LiczydloOddaje') await naEkraniePoObietnicach(() => watki.liczacy().oddaj(ostatniPostep));
    else if (krok === 'LiczydloPada') {
      await naEkraniePoObietnicach(() => watki.liczacy().wywrocSie());
      expect(belka(zlecenie, widac(hak)), 'kolejka próbuje drugi raz sama').toBe('szuka');
      await naEkraniePoObietnicach(() => watki.liczacy().wywrocSie());
    } else nieznany(krok);

    expect(belka(zlecenie, widac(hak)), krok).toBe(stan.belka);
  }

  hak.odmontuj();
});

const RYGLE = { 1: 'DE', 2: 'EF' } as const;

const SESJA = 5;

const DO_KONCA_UKLADANIA_MS = 1000;

const ulozone = (): Promise<void> => naEkraniePoObietnicach(() => void vi.advanceTimersByTime(DO_KONCA_UKLADANIA_MS));

function etap(r: Rozmowa): z.infer<typeof zObrona>['rozmowa'] {
  const [ostatnia] = r.rozmowy.slice(-1);

  if (ostatnia === undefined) return 'nie zaczeta';

  if (ostatnia.length === 0) return 'bez pytan';

  return r.nr < ostatnia.length ? 'pyta' : 'skonczona';
}

it.each(drogi('obrona'))('zakres „obrona”, droga %i: %s', async (_nr, _kroki, { poczatek, kroki }) => {
  let stan = zObrona.parse(poczatek);
  const ramy = noweRamyNaObrone();
  useObrona.setState({ sesja: SESJA, wybrane: { rygiel: RYGLE[1] }, rozmowa: NIEZACZETA });
  const hak = zamontuj((rama: keyof typeof ramy) => usePytania(ramy[rama], SESJA));
  await hak.zmienPoObietnicach(stan.rama);

  for (const { krok, zmiana } of kroki) {
    stan = zObrona.parse({ ...stan, ...zmiana });

    if (krok === 'UkladaPytania') await ulozone();
    else if (krok === 'ZmieniaRame') await hak.zmienPoObietnicach(stan.rama);
    else if (krok === 'WybieraElement') await naEkraniePoObietnicach(() => wybierzElement('rygiel', RYGLE[stan.element]));
    else if (krok === 'OdpowiadaDobrze') {
      const pytania = widac(hak).pytania ?? [];
      const lista = zadane(useObrona.getState().rozmowa, pytania);
      await naEkraniePoObietnicach(() => { for (const p of lista) zmienRozmowe((r) => dalej(odpowiedz(r, p, { rodzaj: 'nieWiem' }), lista.length)); });
    } else nieznany(krok);

    const { pytania } = widac(hak);
    const ruszyJeszczeWTejChwili = stan.saPytania && stan.rama === 'stoi' && stan.rozmowa === 'nie zaczeta';
    expect(etap(useObrona.getState().rozmowa), krok).toBe(ruszyJeszczeWTejChwili ? 'pyta' : stan.rozmowa);
    expect(pytania && pytania.length > 0, `pytania po ${krok}`).toBe(stan.saPytania ? stan.rama === 'stoi' : null);
  }

  hak.odmontuj();
});

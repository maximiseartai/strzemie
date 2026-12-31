import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { dalej, NIEZACZETA, odpowiedz, zadane, type Rozmowa } from '../src/obrona/rozmowa.ts';
import { useObrona, usePytania, wybierzElement, zmienRozmowe } from '../src/obrona/stan.ts';
import { licz, type Postep, type Zlecenie } from '../src/zadania/licz.ts';
import { usePonawiane } from '../src/zadania/usePonawiane.ts';
import { drogiModelu } from './symulacja/drogi-modelu.ts';
import { uruchomHak } from './symulacja/hak.ts';
import { WERSJE } from './symulacja/okno-zadania.ts';
import { noweRamyNaObrone } from './symulacja/ramy-na-obrone.ts';

const zLiczenie = z.object({ belka: z.literal(['nie szuka', 'szuka', 'jest', 'nie udalo sie']) });

const zObrona = z.object({ rama: z.literal(['stoi', 'nie stoi']), element: z.literal([1, 2]), saPytania: z.boolean(), rozmowa: z.literal(['nie zaczeta', 'bez pytan', 'pyta', 'skonczona']) });

const drogi = (zakres: string) => drogiModelu().drogi.filter((d) => d.zakres === zakres).map((d, nr) => [nr + 1, d.kroki.map((k) => k.krok).join(' '), d] as const);

const nieznany = (krok: string): never => { throw new Error(`Test nie zna kroku ${krok}.`); };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

class PracownikNaProbe {
  static ostatni: PracownikNaProbe | null = null;
  static dostal: { readonly nr: number; readonly zlecenie: Zlecenie } | null = null;
  onmessage: ((e: { data: { nr: number; postep: Postep } }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    PracownikNaProbe.ostatni = this;
  }

  postMessage(zlecenie: { readonly nr: number; readonly zlecenie: Zlecenie }): void {
    PracownikNaProbe.dostal = zlecenie;
  }
}

function belka(zlecenie: Zlecenie | null, { aktualne, nieudane }: ReturnType<typeof usePonawiane>): z.infer<typeof zLiczenie>['belka'] {
  if (zlecenie === null) return 'nie szuka';

  if (!aktualne) return 'szuka';

  return nieudane ? 'nie udalo sie' : 'jest';
}

it.each(drogi('liczenie'))('zakres „liczenie”, droga %i: %s', async (_nr, _kroki, { poczatek, kroki }) => {
  vi.stubGlobal('Worker', PracownikNaProbe);
  let zlecenie: Zlecenie | null = null;
  let numer = 6;
  let stan = zLiczenie.parse(poczatek);
  const hak = await uruchomHak<Zlecenie | null, ReturnType<typeof usePonawiane>>(usePonawiane, zlecenie);

  for (const { krok, zmiana } of kroki) {
    stan = zLiczenie.parse({ ...stan, ...zmiana });
    const { ostatni, dostal } = PracownikNaProbe;

    if (krok === 'LiczydloSzuka' && hak.wynik().nieudane) await hak.zrob(hak.wynik().ponow);
    else if (krok === 'LiczydloSzuka') {
      zlecenie = { zadanie: WERSJE[1], od: ++numer, ile: 1, podglad: false };
      await hak.podaj(zlecenie);
    } else if (krok === 'LiczydloOddaje' && dostal) {
      const [postep] = [...licz(dostal.zlecenie)].slice(-1);
      await hak.zrob(() => { if (postep) ostatni?.onmessage?.({ data: { nr: dostal.nr, postep } }); });
    } else if (krok === 'LiczydloPada') await hak.zrob(() => ostatni?.onerror?.());
    else nieznany(krok);

    expect(belka(zlecenie, hak.wynik()), krok).toBe(stan.belka);
  }

  await hak.zniknij();
});

const RYGLE = { 1: 'DE', 2: 'EF' } as const;

const SESJA = 5;

const DO_KONCA_UKLADANIA_MS = 1000;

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
  const hak = await uruchomHak(({ rama }: { readonly rama: keyof typeof ramy }) => usePytania(ramy[rama], SESJA), { rama: stan.rama });
  const ulozone = (): Promise<void> => hak.zrob(() => void vi.advanceTimersByTime(DO_KONCA_UKLADANIA_MS));

  for (const { krok, zmiana } of kroki) {
    stan = zObrona.parse({ ...stan, ...zmiana });

    if (krok === 'UkladaPytania') await ulozone();
    else if (krok === 'ZmieniaRame') await hak.podaj({ rama: stan.rama });
    else if (krok === 'WybieraElement') await hak.zrob(() => wybierzElement('rygiel', RYGLE[stan.element]));
    else if (krok === 'OdpowiadaDobrze') {
      const pytania = hak.wynik().pytania ?? [];
      const lista = zadane(useObrona.getState().rozmowa, pytania);
      await hak.zrob(() => { for (const p of lista) zmienRozmowe((r) => dalej(odpowiedz(r, p, { rodzaj: 'nieWiem' }), lista.length)); });
    } else nieznany(krok);

    const { pytania } = hak.wynik();
    const ruszyJeszczeWTejChwili = stan.saPytania && stan.rama === 'stoi' && stan.rozmowa === 'nie zaczeta';
    expect(etap(useObrona.getState().rozmowa), krok).toBe(ruszyJeszczeWTejChwili ? 'pyta' : stan.rozmowa);
    expect(pytania && pytania.length > 0, `pytania po ${krok}`).toBe(stan.saPytania ? stan.rama === 'stoi' : null);
  }

  await hak.zniknij();
});

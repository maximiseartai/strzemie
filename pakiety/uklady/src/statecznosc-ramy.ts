import type { Plaszczyzna, Uwaga } from '@strzemie/silnik';
import { ciagPreta } from './ciagi.ts';
import { jestSlupem, oslabRygle, SZTYWNOSC_RYGLI } from './dlugosc.ts';
import { pekaniePreta } from './material-preta.ts';
import type { PretModelu } from './model.ts';
import { iloczyn, wiersz, type Wektor } from './osie.ts';
import { najgorszaKombinacja, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { wyboczenie, type Wyboczenie } from './statyka/wyboczenie.ts';
import { mnoznikiTeraz, osOdksztalcona, przedzialyPreta, type Policzony } from './wyniki.ts';

export const PROGI_DRUGIEGO_RZEDU = {
  stal: { mnoznik: 10, norma: 'EC3-1-1:2006', punkt: '5.2.1(3)' },
  zwiekszenie: { mnoznik: 3, norma: 'EC3-1-1:2006', punkt: '5.2.2(5)B' },
  zelbet: { przyrost: 0.1, norma: 'EC2-1-1:2008', punkt: '5.8.2(6)' },
} as const;

export type PotrzebaDrugiegoRzedu = 'pomijalny' | 'zwiekszenie' | 'dokladny' | 'wyboczona';

export interface SciskanyCiag {
  prety: readonly string[];
  slup: boolean;
  L: number;
  N: number;
  Nkr: number;
  l0: number;
  decyduje: boolean;
}

export interface StatecznoscRamy {
  mnoznik: number;
  zelbet: boolean;
  potrzeba: PotrzebaDrugiegoRzedu;
  powiekszenie: number | null;
  sciskane: readonly SciskanyCiag[];
  postac: NonNullable<Wyboczenie['postac']>;
  kombinacja: KombinacjaRamy | null;
}

export type WynikStatecznosci = { ok: true; wynik: StatecznoscRamy } | { ok: false; uwagi: readonly Uwaga[] };

const NIC_NIE_SCISKA: Uwaga = { poziom: 'informacja', pole: 'prety', tresc: 'Żaden pręt nie jest ściskany, więc rama się nie wyboczy.' };

const PUNKTOW = 24;

const MM_NA_M = 1000;

function sredniaSila(rama: Policzony, stan: Stan, nr: number): number {
  return przedzialyPreta(rama, stan, nr, 'N').reduce((s, { od, do: dokad, a }) => {
    const h = dokad - od;

    return s + a.reduce((q, c, k) => q + (c * h ** (k + 1)) / (k + 1), 0);
  }, 0) / rama.model.prety[nr]!.L;
}

type Skrecenie = Record<Plaszczyzna, number>;

function przechylyPreta({ osie, nr, L }: PretModelu, { wynik, stan }: NonNullable<Wyboczenie['postac']>): Skrecenie {
  const os = osOdksztalcona(wynik, stan, nr, PUNKTOW);
  const wynikowe: Skrecenie = { pion: 0, bok: 0 };

  for (let i = 0; i < PUNKTOW; i++) {
    const d: Wektor = [0, 1, 2].map((k) => (os[3 * (i + 1) + k]! - os[3 * i + k]!) / MM_NA_M) as [number, number, number];

    wynikowe.pion += (iloczyn(d, wiersz(osie, 1)) ** 2 * PUNKTOW) / L;
    wynikowe.bok += (iloczyn(d, wiersz(osie, 2)) ** 2 * PUNKTOW) / L;
  }

  return wynikowe;
}

const razem = ({ pion, bok }: Skrecenie): number => pion + bok;

type Szukany = Wyboczenie & { kombinacja: KombinacjaRamy | null };

const NAJWIECEJ_POPRAWEK = 8;

const NAJWIECEJ_SLUPOW_NA_START = 6;

function najgorszeWyboczenie(r: RamaWKombinacjach, oslabiony: Policzony): Szukany | null {
  const { rama } = r;
  const policzone = new Map<string, Szukany>();

  const licz = (kombinacja: KombinacjaRamy): Szukany => {
    const klucz = kombinacja.mnozniki.join(' ');
    const jest = policzone.get(klucz) ?? { ...wyboczenie(oslabiony, kombinacja.mnozniki, { elementy: [] }), kombinacja };
    policzone.set(klucz, jest);

    return jest;
  };

  const dlaWag = (wagi: readonly number[]) => najgorszaKombinacja(r, 'sgn', (stan) => wagi.reduce((s, w, nr) => (w === 0 ? s : s - w * sredniaSila(rama, stan, nr)), 0), ['prosta']);
  const { prety } = rama.model;
  const samTen = (nr: number) => prety.map((p) => Number(p.nr === nr));

  const najbardziejSciskane = prety.map((p) => ({ nr: p.nr, N: dlaWag(samTen(p.nr)).skutek })).filter(({ N }) => N > 0).toSorted((a, b) => b.N - a.N).slice(0, NAJWIECEJ_SLUPOW_NA_START);

  for (const start of [prety.map(() => 1), ...najbardziejSciskane.map(({ nr }) => samTen(nr))]) {
    let teraz = licz(dlaWag(start));

    for (let i = 0; i < NAJWIECEJ_POPRAWEK && teraz.postac; i++) {
      const { postac } = teraz;
      const nastepna = licz(dlaWag(prety.map((p) => razem(przechylyPreta(p, postac)))));

      if (nastepna === teraz) break;
      teraz = nastepna;
    }
  }

  return [...policzone.values()].reduce<Szukany | null>((a, b) => (b.uwagi.length > 0 && !a ? b : b.mnoznik !== null && (a?.mnoznik ?? Infinity) > b.mnoznik ? b : a), null);
}

const DECYDUJE_OD = 0.7;

const PRACUJE_OD = 0.2;

type Badany = Omit<SciskanyCiag, 'decyduje'> & { wykorzystanie: number; praca: number };

function badanyCiag(ciag: readonly string[], { model }: Policzony, N: Float64Array, postac: NonNullable<Wyboczenie['postac']>, mnoznik: number): Badany[] {
  const prety = ciag.map((id) => model.prety[model.numerPreta.get(id)!]!);
  const najbardziej = prety.reduce((a, b) => (N[b.nr]! < N[a.nr]! ? b : a));
  const sila = -N[najbardziej.nr]!;

  if (sila <= 0) return [];
  const { pion, bok } = przechylyPreta(najbardziej, postac);
  const { E, I, Ibok } = najbardziej.cechy;
  const EI = E * (bok > pion ? Ibok : I);
  const L = prety.reduce((s, p) => s + p.L, 0);
  const Nkr = mnoznik * sila;

  return [{
    prety: ciag, slup: jestSlupem(najbardziej) && najbardziej.dane.praca === undefined, L, N: sila, Nkr, l0: Math.PI * Math.sqrt(EI / Nkr),
    wykorzystanie: L * Math.sqrt(sila / EI), praca: prety.reduce((s, p) => s + Math.max(-N[p.nr]!, 0) * razem(przechylyPreta(p, postac)), 0),
  }];
}

const najwieksze = (lista: readonly Badany[], ile: (c: Badany) => number): number => lista.reduce((m, c) => Math.max(m, ile(c)), 0);

function sciskaneCiagi(policzony: Policzony, N: Float64Array, postac: NonNullable<Wyboczenie['postac']>, mnoznik: number): SciskanyCiag[] {
  const { uklad, prety } = policzony.model;
  const ciagi = new Map(prety.map((p) => ciagPreta(uklad, p.dane.id)).map((ciag) => [ciag.join('\n'), ciag]));
  const badane = [...ciagi.values()].flatMap((ciag) => badanyCiag(ciag, policzony, N, postac, mnoznik));
  const zPraca = najwieksze(badane, (c) => c.praca) * PRACUJE_OD;

  return badane.map(({ wykorzystanie, praca, ...c }) => ({
    ...c, decyduje: praca >= zPraca && wykorzystanie >= DECYDUJE_OD * najwieksze(badane, (q) => (q.slup === c.slup && q.praca >= zPraca ? q.wykorzystanie : 0)),
  })).toSorted((a, b) => Number(b.slup) - Number(a.slup) || b.N - a.N);
}

export const powiekszeniePrzechylu = (mnoznik: number): number | null => (mnoznik > 1 ? 1 / (1 - 1 / mnoznik) : null);

export function potrzebaDrugiegoRzedu(mnoznik: number, zelbet: boolean): PotrzebaDrugiegoRzedu {
  const { stal, zwiekszenie, zelbet: { przyrost } } = PROGI_DRUGIEGO_RZEDU;
  const razy = powiekszeniePrzechylu(mnoznik);

  if (razy === null) return 'wyboczona';

  if (zelbet ? razy - 1 < przyrost : mnoznik >= stal.mnoznik) return 'pomijalny';

  return mnoznik > zwiekszenie.mnoznik ? 'zwiekszenie' : 'dokladny';
}

export function statecznoscRamy(rama: RamaWKombinacjach | Policzony): WynikStatecznosci {
  const zKombinacji = 'wersje' in rama ? rama : null;
  const policzony = 'wersje' in rama ? rama.rama : rama;
  const { model } = policzony;
  const oslabiony: Policzony = { ...policzony, model: oslabRygle(model, SZTYWNOSC_RYGLI) };
  const w = zKombinacji ? najgorszeWyboczenie(zKombinacji, oslabiony) : { ...wyboczenie(oslabiony, mnoznikiTeraz(model.uklad.przypadki), { elementy: [] }), kombinacja: null };

  if (w === null || w.mnoznik === null || w.postac === null) return { ok: false, uwagi: w && w.uwagi.length > 0 ? w.uwagi : [NIC_NIE_SCISKA] };
  const { mnoznik, postac, kombinacja } = w;
  const zelbet = model.prety.some((p) => pekaniePreta(model.uklad, p.dane) === 'peka');

  return { ok: true, wynik: { mnoznik, zelbet, potrzeba: potrzebaDrugiegoRzedu(mnoznik, zelbet), powiekszenie: powiekszeniePrzechylu(mnoznik), sciskane: sciskaneCiagi(oslabiony, w.N, postac, mnoznik), postac, kombinacja } };
}

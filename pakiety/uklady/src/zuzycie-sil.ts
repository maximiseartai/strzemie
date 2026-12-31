import type { Uwaga } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { SilaPreta } from './obwiednia.ts';
import type { OpisPrzypadku, RamaWKombinacjach } from './rama.ts';
import type { ObciazenieUkladu } from './schemat.ts';
import type { Pominiete } from './statyka/obciazenia.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { wartosc } from './wyniki.ts';

export interface PunktSily {
  x: number;
  wartosc: number;
}

export interface WykresSily {
  opis: OpisPrzypadku;
  L: number;
  punkty: readonly PunktSily[];
  pomijalna: number;
}

export class Odmowa {
  readonly co: string;

  constructor(co: string) {
    this.co = co;
  }
}

export type Zuzycie = { readonly [S in SilaPreta]: readonly number[] | null };

export type RachunekSil<W extends Zuzycie> = { readonly [S in SilaPreta]: (wykresy: readonly WykresSily[]) => W[S] | Odmowa };

const NAZWY = {
  N: ['siła podłużna', 'kN'], V: ['siła poprzeczna', 'kN'], M: ['zginanie', 'kNm'], T: ['skręcanie', 'kNm'], Vbok: ['ścinanie w bok', 'kN'], Mbok: ['zginanie w bok', 'kNm'],
} as const satisfies Record<SilaPreta, readonly [string, string]>;

const SILY = Object.keys(NAZWY) as SilaPreta[];

const RZEDU_ZAOKRAGLEN = 1e-6;

const najwieksza = (wykresy: readonly WykresSily[]): number => Math.max(0, ...wykresy.flatMap(({ punkty }) => punkty.map((p) => Math.abs(p.wartosc))));

export const nieLiczyTejSily = (sila: SilaPreta) => (wykresy: readonly WykresSily[]): null | Odmowa => {
  const [nazwa, jednostka] = NAZWY[sila];

  return wykresy.every(({ punkty, pomijalna }) => punkty.every((p) => Math.abs(p.wartosc) <= pomijalna)) ? null : new Odmowa(`${nazwa} około ${zapisKrotko(najwieksza(wykresy))}\u202f${jednostka}`);
};

const POMINIETE = {
  kierunek: 'obciążenie w kierunku, w którym ten układ się nie rusza', pozaPretem: 'obciążenie, które wystaje poza pręt', brakPodpory: 'wymuszony ruch, którego nic nie trzyma', brakWymiarow: 'nierówne ogrzanie', przejazd: 'przejazd pojazdu',
} as const satisfies Record<Pominiete['powod'], string>;

const NIE_WIDAC_W_SILACH = {
  temperatura: 'ogrzanie', sila: null, liniowe: null, moment: null, skrecajacy: null, skrecajace_liniowe: null, pojazd: null, silaWezla: null, momentWezla: null, osiadanie: null,
} as const satisfies Record<ObciazenieUkladu['rodzaj'], string | null>;

function pozaSilami({ rama: { obciazenia, model } }: RamaWKombinacjach): string[] {
  return [...obciazenia.pominiete.map(({ powod }) => POMINIETE[powod]), ...model.uklad.obciazenia.flatMap(({ rodzaj }) => NIE_WIDAC_W_SILACH[rodzaj] ?? [])];
}

const PUNKTOW_NA_PRZEDZIAL = WSPOLCZYNNIKI + 1;

function wykresyPreta({ rama, opis, wersje }: RamaWKombinacjach, nr: number): Record<SilaPreta, WykresSily[]> {
  const granice = rama.obciazenia.granice[nr]!;
  const L = granice[granice.length - 1]!;

  const odczytaj = ({ W }: Stan, sila: SilaPreta): PunktSily[] => Array.from({ length: granice.length - 1 }, (_, j) => {
    const p = (rama.przedzialy[nr]! + j) * NA_PRZEDZIAL + WIELKOSCI.indexOf(sila) * WSPOLCZYNNIKI;
    const [od, dlugosc] = [granice[j]!, granice[j + 1]! - granice[j]!];

    return Array.from({ length: PUNKTOW_NA_PRZEDZIAL }, (__, i) => {
      const t = (dlugosc * i) / (PUNKTOW_NA_PRZEDZIAL - 1);

      return { x: od + t, wartosc: wartosc(W.subarray(p, p + WSPOLCZYNNIKI), t) };
    });
  }).flat();

  const stany = wersje.flatMap(({ dodatek }) => (dodatek ?? rama.stany).map((stan, k) => ({ opis: opis[k]!, sily: SILY.map((sila) => odczytaj(stan, sila)) })));
  const poSile = SILY.map((_, i) => stany.map(({ opis: przypadek, sily }): WykresSily => ({ opis: przypadek, L, punkty: sily[i]!, pomijalna: RZEDU_ZAOKRAGLEN * (1 + Math.max(...sily.flat().map((p) => Math.abs(p.wartosc)))) })));

  return Object.fromEntries(SILY.map((sila, i) => [sila, poSile[i]!])) as Record<SilaPreta, WykresSily[]>;
}

export class ZuzyteSily<W extends Zuzycie = Zuzycie> {
  readonly wynik: W;

  protected declare readonly zBramki: true;

  private constructor(wynik: W) {
    this.wynik = wynik;
  }

  static zRamy<W extends Zuzycie>(r: RamaWKombinacjach, nr: number, rachunek: RachunekSil<W>): ZuzyteSily<W> | { odmowy: string[] } {
    const wykresy = wykresyPreta(r, nr);
    const wyniki = SILY.map((sila) => [sila, rachunek[sila](wykresy[sila])] as const);
    const odmowy = new Set([...wyniki.flatMap(([, w]) => (w instanceof Odmowa ? [w.co] : [])), ...pozaSilami(r)]);

    return odmowy.size > 0 ? { odmowy: [...odmowy] } : new ZuzyteSily(Object.fromEntries(wyniki) as W);
  }
}

export type WynikElementuStalowego<Tresc> = ({ ok: true; sily: ZuzyteSily } & Tresc) | { ok: false; uwagi: Uwaga[] };

const WYLICZENIE = new Intl.ListFormat('pl', { type: 'conjunction' });

export const czegoNieLiczy = (odmowy: readonly string[]): string => `Na tę belkę działa też ${WYLICZENIE.format(odmowy)}. Tego program jeszcze nie sprawdza, więc nie wie, czy belka wytrzyma.`;

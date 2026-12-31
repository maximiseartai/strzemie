import type { Uwaga } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { SilaPreta } from './obwiednia.ts';
import type { OpisPrzypadku, RamaWKombinacjach } from './rama.ts';
import type { ObciazenieUkladu, Uklad } from './schemat.ts';
import type { Pominiete } from './statyka/obciazenia.ts';
import { uwagaPominietego } from './policz.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { wartosc } from './wyniki.ts';

export interface PunktSily {
  x: number;
  wartosc: number;
}

export interface WykresSily {
  zwrot: OpisPrzypadku['zwrot'];
  L: number;
  punkty: readonly PunktSily[];
  pomijalna: number;
}

export type WykresySil = Readonly<Record<SilaPreta, readonly WykresSily[]>>;

export class Odmowa {
  readonly co: string;

  constructor(co: string) {
    this.co = co;
  }
}

export type LiczenieSily = 'liczona' | ((wykresy: readonly WykresSily[]) => Odmowa | null);

export interface RachunekSil extends Readonly<Record<SilaPreta, LiczenieSily>> {
  readonly ogrzanie: 'liczone' | 'nieliczone';
  readonly zBoku: 'liczone' | 'trzymane';
}

const kazdaSila = <T>(f: (sila: SilaPreta) => T): Record<SilaPreta, T> => ({ N: f('N'), V: f('V'), M: f('M'), T: f('T'), Vbok: f('Vbok'), Mbok: f('Mbok') });

const NAZWY = {
  N: ['siła podłużna', 'kN'], V: ['siła poprzeczna', 'kN'], M: ['zginanie', 'kNm'], T: ['skręcanie', 'kNm'], Vbok: ['ścinanie w bok', 'kN'], Mbok: ['zginanie w bok', 'kNm'],
} as const satisfies Record<SilaPreta, readonly [string, string]>;

const RZEDU_ZAOKRAGLEN = 1e-6;

const najwieksza = (wykresy: readonly WykresSily[]): number => Math.max(0, ...wykresy.flatMap(({ punkty }) => punkty.map((p) => Math.abs(p.wartosc))));

export const nieLiczyTejSily = (sila: SilaPreta) => (wykresy: readonly WykresSily[]): Odmowa | null => {
  const [nazwa, jednostka] = NAZWY[sila];

  return wykresy.every(({ punkty, pomijalna }) => punkty.every((p) => Math.abs(p.wartosc) <= pomijalna)) ? null : new Odmowa(`${nazwa} około ${zapisKrotko(najwieksza(wykresy))}\u202f${jednostka}`);
};

const ZMIENIA_SILY = { kierunek: true, pozaPretem: true, brakPodpory: false, brakWymiarow: true, przejazd: true } as const satisfies Record<Pominiete['powod'], boolean>;

const WIDAC_W_SILACH = {
  temperatura: false, sila: true, liniowe: true, moment: true, skrecajacy: true, skrecajace_liniowe: true, pojazd: true, silaWezla: true, momentWezla: true, osiadanie: true,
} as const satisfies Record<ObciazenieUkladu['rodzaj'], boolean>;

const PUNKTOW_NA_PRZEDZIAL = WSPOLCZYNNIKI + 1;

type Rama = Pick<RamaWKombinacjach, 'rama' | 'wersje'> & { opis: readonly Pick<OpisPrzypadku, 'zwrot'>[] | null };

function wykresyPretow({ rama, opis, wersje }: Rama, prety: readonly number[]): WykresySil {
  const przedzialy: { nr: number; odPoczatku: number; dlugosc: number }[] = [];
  let L = 0;

  for (const nrPreta of prety) {
    const granice = wymagane(rama.obciazenia.granice[nrPreta], `granice pręta ${nrPreta}`);
    const pierwszy = wymagane(rama.przedzialy[nrPreta], `przedziały pręta ${nrPreta}`);
    let przed = 0;

    for (const [j, dokad] of granice.entries()) {
      if (j > 0) przedzialy.push({ nr: pierwszy + j - 1, odPoczatku: L + przed, dlugosc: dokad - przed });
      przed = dokad;
    }

    L += przed;
  }

  const odczytaj = ({ W }: Stan, sila: SilaPreta): PunktSily[] => przedzialy.flatMap(({ nr, odPoczatku, dlugosc }) => {
    const p = nr * NA_PRZEDZIAL + WIELKOSCI.indexOf(sila) * WSPOLCZYNNIKI;
    const wspolczynniki = W.subarray(p, p + WSPOLCZYNNIKI);

    return Array.from({ length: PUNKTOW_NA_PRZEDZIAL }, (_, i) => {
      const t = (dlugosc * i) / (PUNKTOW_NA_PRZEDZIAL - 1);

      return { x: odPoczatku + t, wartosc: wartosc(wspolczynniki, t) };
    });
  });

  const stany = wersje.flatMap(({ dodatek }) => (dodatek ?? rama.stany).map((stan, k) => {
    const sily = kazdaSila((sila) => odczytaj(stan, sila));
    const pomijalna = RZEDU_ZAOKRAGLEN * (1 + Math.max(...Object.values(sily).flatMap((punkty) => punkty.map((p) => Math.abs(p.wartosc)))));

    return { zwrot: opis ? wymagane(opis[k], `opis przypadku ${k}`).zwrot : null, sily, pomijalna };
  }));

  return kazdaSila((sila) => stany.map(({ zwrot, sily, pomijalna }) => ({ zwrot, L, punkty: sily[sila], pomijalna })));
}

export interface Odmowy {
  odmowy: readonly string[];
  pominiete: readonly Uwaga[];
}

const naUwagi = (uklad: Uklad, pominiete: readonly Pominiete[]): Uwaga[] => pominiete.map((p) => ({ ...uwagaPominietego(uklad, p), poziom: 'blad' }));

export const pominieteWRamie = ({ rama: { model: { uklad }, obciazenia } }: Pick<RamaWKombinacjach, 'rama'>): Uwaga[] => naUwagi(uklad, obciazenia.pominiete.filter(({ powod }) => ZMIENIA_SILY[powod]));

export class ZuzyteSily {
  readonly #r: Rama;

  readonly #prety: readonly number[];

  #odczytane: WykresySil | null = null;

  private constructor(r: Rama, prety: readonly number[]) {
    this.#r = r;
    this.#prety = prety;
  }

  static zRamy(r: Rama, prety: readonly number[], rachunek: RachunekSil): ZuzyteSily | Odmowy {
    const { model: { uklad }, obciazenia } = r.rama;
    const sily = new ZuzyteSily(r, prety);

    const wyniki = Object.values(kazdaSila((sila) => {
      const liczenie = rachunek[sila];

      return liczenie === 'liczona' ? null : liczenie(sily.wykresy[sila]);
    }));

    const nieWidac = rachunek.ogrzanie === 'nieliczone' && uklad.obciazenia.some(({ rodzaj }) => !WIDAC_W_SILACH[rodzaj]);
    const odmowy = new Set([...wyniki.flatMap((w) => (w ? [w.co] : [])), ...(nieWidac ? ['ogrzanie'] : [])]);
    const pominiete = obciazenia.pominiete.filter(({ powod, samoWBok }) => ZMIENIA_SILY[powod] && !(samoWBok && rachunek.zBoku === 'trzymane'));

    return odmowy.size > 0 || pominiete.length > 0 ? { odmowy: [...odmowy], pominiete: naUwagi(uklad, pominiete) } : sily;
  }

  get wykresy(): WykresySil { return (this.#odczytane ??= wykresyPretow(this.#r, this.#prety)); }
}

export type WynikElementu<Tresc> = ({ ok: true; sily: ZuzyteSily } & Tresc) | { ok: false; uwagi: Uwaga[] };

export const LICZY_WSZYSTKIE_SILY = {
  ogrzanie: 'liczone', zBoku: 'liczone', N: 'liczona', V: 'liczona', M: 'liczona', T: 'liczona', Vbok: 'liczona', Mbok: 'liczona',
} as const satisfies RachunekSil;

const WYLICZENIE = new Intl.ListFormat('pl', { type: 'conjunction' });

const TEN_ELEMENT = { belka: ['tę belkę', 'belka'], slup: ['ten słup', 'słup'], stopa: ['tę stopę', 'stopa'] } as const;

export function uwagiOdmowy(element: keyof typeof TEN_ELEMENT, { odmowy, pominiete }: Odmowy): Uwaga[] {
  const [biernik, mianownik] = TEN_ELEMENT[element];
  const bezRachunku = odmowy.length > 0 ? [`Na ${biernik} działa też ${WYLICZENIE.format(odmowy)}. Tego program jeszcze nie sprawdza, więc nie wie, czy ${mianownik} wytrzyma.`] : [];
  const bezCzesci = pominiete.map((p): Uwaga => ({ ...p, tresc: `${p.tresc} Dlatego program nie wie, czy ${mianownik} wytrzyma.` }));

  return [...bezRachunku.map((tresc): Uwaga => ({ poziom: 'blad', pole: 'elementy', tresc })), ...bezCzesci];
}

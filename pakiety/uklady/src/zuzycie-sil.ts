import type { Uwaga } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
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

export interface RachunekSil extends Readonly<Record<SilaPreta, (wykresy: readonly WykresSily[]) => Odmowa | null>> {
  readonly ogrzanie: 'liczone' | 'nieliczone';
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

const POMINIETE = {
  kierunek: 'obciążenie w kierunku, w którym ten układ się nie rusza', pozaPretem: 'obciążenie, które wystaje poza pręt', brakPodpory: null, brakWymiarow: 'nierówne ogrzanie', przejazd: 'przejazd pojazdu',
} as const satisfies Record<Pominiete['powod'], string | null>;

export const pominieteSlowami = (pominiete: readonly Pominiete[]): string[] => pominiete.flatMap(({ powod }) => POMINIETE[powod] ?? []);

const WIDAC_W_SILACH = {
  temperatura: false, sila: true, liniowe: true, moment: true, skrecajacy: true, skrecajace_liniowe: true, pojazd: true, silaWezla: true, momentWezla: true, osiadanie: true,
} as const satisfies Record<ObciazenieUkladu['rodzaj'], boolean>;

const PUNKTOW_NA_PRZEDZIAL = WSPOLCZYNNIKI + 1;

type Rama = Pick<RamaWKombinacjach, 'rama' | 'wersje'> & { opis: readonly Pick<OpisPrzypadku, 'zwrot'>[] };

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

    return { zwrot: wymagane(opis[k], `opis przypadku ${k}`).zwrot, sily, pomijalna };
  }));

  return kazdaSila((sila) => stany.map(({ zwrot, sily, pomijalna }) => ({ zwrot, L, punkty: sily[sila], pomijalna })));
}

export interface Odmowy {
  odmowy: readonly string[];
}

export class ZuzyteSily {
  readonly wykresy: WykresySil;

  protected declare readonly zBramki: true;

  private constructor(wykresy: WykresySil) {
    this.wykresy = wykresy;
  }

  static zRamy(r: Rama, prety: readonly number[], rachunek: RachunekSil): ZuzyteSily | Odmowy {
    const wykresy = wykresyPretow(r, prety);
    const wyniki = Object.values(kazdaSila((sila) => rachunek[sila](wykresy[sila])));
    const nieWidac = rachunek.ogrzanie === 'nieliczone' && r.rama.model.uklad.obciazenia.some(({ rodzaj }) => !WIDAC_W_SILACH[rodzaj]);
    const odmowy = new Set([...wyniki.flatMap((w) => (w ? [w.co] : [])), ...pominieteSlowami(r.rama.obciazenia.pominiete), ...(nieWidac ? ['ogrzanie'] : [])]);

    return odmowy.size > 0 ? { odmowy: [...odmowy] } : new ZuzyteSily(wykresy);
  }
}

export type WynikElementu<Tresc> = ({ ok: true; sily: ZuzyteSily } & Tresc) | { ok: false; uwagi: Uwaga[] };

const WYLICZENIE = new Intl.ListFormat('pl', { type: 'conjunction' });

const TEN_ELEMENT = { belka: ['tę belkę', 'belka'], slup: ['ten słup', 'słup'], rygiel: ['ten rygiel', 'rygiel'] } as const;

export function czegoNieLiczy(na: keyof typeof TEN_ELEMENT, odmowy: readonly string[]): string {
  const [biernik, mianownik] = TEN_ELEMENT[na];

  return `Na ${biernik} działa też ${WYLICZENIE.format(odmowy)}. Tego program jeszcze nie sprawdza, więc nie wie, czy ${mianownik} wytrzyma.`;
}

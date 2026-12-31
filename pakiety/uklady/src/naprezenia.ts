import type { StanKombinacji } from '@strzemie/silnik';
import { miejscePreta, type MiejscePreta } from './obwiednia.ts';
import { najgorszaKombinacja, stanKombinacjiRamy, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI, type Wielkosc } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { miejscaZerowe, pochodna, wartosc, type Policzony } from './wyniki.ts';

const NORMALNE = ['N', 'M', 'Mbok'] as const satisfies readonly Wielkosc[];

export type WplywSil = Readonly<Record<(typeof NORMALNE)[number], number>>;

export interface NaprezenieWPrecie extends MiejscePreta {
  mpa: number;
}

export interface NaprezenieWKombinacji extends NaprezenieWPrecie {
  kombinacja: KombinacjaRamy;
}

export interface SilyWMiejscu {
  N: number;
  V: number;
  M: number;
  Vbok: number;
  Mbok: number;
  T: number;
}

const PROB_NA_PRECIE = 8;

const NAJWIECEJ_POPRAWEK = 6;

const TO_SAMO_MPA = 1e-9;

const wspolczynniki = ({ przedzialy }: Policzony, { W }: Stan, sila: Wielkosc, nr: number, przedzial: number): Float64Array => {
  const p = (przedzialy[nr]! + przedzial) * NA_PRZEDZIAL + WIELKOSCI.indexOf(sila) * WSPOLCZYNNIKI;

  return W.subarray(p, p + WSPOLCZYNNIKI);
};

const silaTu = (rama: Policzony, stan: Stan, sila: Wielkosc, { nr, przedzial, x }: MiejscePreta): number =>
  wartosc(wspolczynniki(rama, stan, sila, nr, przedzial), x - rama.obciazenia.granice[nr]![przedzial]!);

const naprezenieTu = (rama: Policzony, stan: Stan, wplyw: WplywSil, miejsce: MiejscePreta): number => NORMALNE.reduce((s, sila) => s + wplyw[sila] * silaTu(rama, stan, sila, miejsce), 0);

export const silyWMiejscu = (rama: Policzony, stan: Stan, miejsce: MiejscePreta): SilyWMiejscu => {
  const sila = (co: Wielkosc) => silaTu(rama, stan, co, miejsce);

  return { N: sila('N'), V: sila('V'), M: sila('M'), Vbok: sila('Vbok'), Mbok: sila('Mbok'), T: sila('T') };
};

const wieksze = <T extends { mpa: number }>(a: T, b: T): T => (Math.abs(b.mpa) > Math.abs(a.mpa) + TO_SAMO_MPA ? b : a);

export function najwiekszeNaprezenie(rama: Policzony, stan: Stan, nr: number, punkty: readonly WplywSil[]): NaprezenieWPrecie {
  const granice = rama.obciazenia.granice[nr]!;
  let naj: NaprezenieWPrecie = { nr, x: 0, przedzial: 0, mpa: 0 };

  for (const wplyw of punkty) {
    for (let przedzial = 0; przedzial < granice.length - 1; przedzial++) {
      const [x0, h] = [granice[przedzial]!, granice[przedzial + 1]! - granice[przedzial]!];
      const w = new Float64Array(WSPOLCZYNNIKI);

      for (const sila of NORMALNE) wspolczynniki(rama, stan, sila, nr, przedzial).forEach((c, i) => { w[i]! += wplyw[sila] * c; });

      for (const t of [0, ...miejscaZerowe(pochodna(w), h), h]) naj = wieksze(naj, { nr, x: x0 + t, przedzial, mpa: wartosc(w, t) });
    }
  }

  return naj;
}

export function najwiekszeNaprezenieTu(rama: Policzony, stan: Stan, miejsce: MiejscePreta, punkty: readonly WplywSil[]): NaprezenieWPrecie {
  return punkty.map((wplyw) => ({ ...miejsce, mpa: naprezenieTu(rama, stan, wplyw, miejsce) })).reduce(wieksze);
}

export function najwiekszeNaprezenieWKombinacjachTu(r: RamaWKombinacjach, stan: StanKombinacji, miejsce: MiejscePreta, punkty: readonly WplywSil[]): NaprezenieWKombinacji {
  return punkty.flatMap((wplyw) => ([1, -1] as const).map((znak): NaprezenieWKombinacji => {
    const { skutek, ...kombinacja } = najgorszaKombinacja(r, stan, (s) => znak * naprezenieTu(r.rama, s, wplyw, miejsce));

    return { ...miejsce, mpa: znak * skutek, kombinacja };
  })).reduce(wieksze);
}

export function najwiekszeNaprezenieWKombinacjach(r: RamaWKombinacjach, stan: StanKombinacji, nr: number, punkty: readonly WplywSil[]): NaprezenieWKombinacji {
  const L = r.rama.model.prety[nr]!.L;
  const proby = Array.from({ length: PROB_NA_PRECIE + 1 }, (_, i) => (L * i) / PROB_NA_PRECIE).flatMap((x) => [miejscePreta(r, nr, x, -1), miejscePreta(r, nr, x, 1)]);
  let naj = proby.map((m) => najwiekszeNaprezenieWKombinacjachTu(r, stan, m, punkty)).reduce(wieksze);

  for (let i = 0; i < NAJWIECEJ_POPRAWEK; i++) {
    const { mpa: _, ...miejsce } = najwiekszeNaprezenie(r.rama, stanKombinacjiRamy(r, naj.kombinacja), nr, punkty);
    const nowe = wieksze(naj, najwiekszeNaprezenieWKombinacjachTu(r, stan, miejsce, punkty));

    if (nowe === naj) break;
    naj = nowe;
  }

  return naj;
}

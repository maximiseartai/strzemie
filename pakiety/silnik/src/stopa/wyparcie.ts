import { tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneStopy } from './dane.ts';
import { cisnienieWody, naprezenieCalkowite, type Podloze } from './podloze.ts';

const WYPARCIE = { punkt: 'EC7, 10.2, tabl. A.15', gammaGdst: 1, gammaGstb: 0.9 } as const;

export interface WyparcieDna {
  readonly warstwa: number;
  readonly nazwa: string;
  readonly cisnienie: number;
  readonly ciezar: number;
  readonly wytezenie: number;
}

export function wyparcieDna({ stopa: { glebokosc: D } }: Pick<DaneStopy, 'stopa'>, podloze: Podloze, slad?: Krok[]): WyparcieDna | null {
  const kandydaci = podloze.warstwy.flatMap(({ strop, nazwa, wodaUstabilizowana }, warstwa): (WyparcieDna & { strop: number })[] => {
    if (wodaUstabilizowana === undefined || strop <= D) return [];

    const cisnienie = WYPARCIE.gammaGdst * cisnienieWody(podloze, strop);
    const ciezar = WYPARCIE.gammaGstb * (naprezenieCalkowite(podloze, strop) - naprezenieCalkowite(podloze, D));

    return [{ warstwa, nazwa, strop, cisnienie, ciezar, wytezenie: cisnienie / ciezar }];
  });

  const najgorszy = kandydaci.toSorted((a, b) => b.wytezenie - a.wytezenie)[0];

  if (najgorszy === undefined) return null;

  const { strop, ...wynik } = najgorszy;

  slad?.push(
    { symbol: 'u_{dst}', nazwa: 'Ciśnienie wody pod korkiem', opis: 'Woda z tej warstwy pcha w górę grunt, który został pod dnem wykopu.', wynik: wynik.cisnienie, jednostka: 'kPa', wzor: String.raw`u_{dst} = \gamma_{G;dst} \cdot u(z_s)`, podstawienie: String.raw`${t(WYPARCIE.gammaGdst)} \cdot ${tex(cisnienieWody(podloze, strop), 2)}`, punkt: WYPARCIE.punkt },
    { symbol: String.raw`\sigma_{stb}`, nazwa: 'Ciężar korka', opis: 'Tyle gruntu zostaje między dnem wykopu a tą warstwą. Stopy jeszcze nie ma.', wynik: wynik.ciezar, jednostka: 'kPa', wzor: String.raw`\sigma_{stb} = \gamma_{G;stb} \cdot (\sigma(z_s) - \sigma(D))`, podstawienie: String.raw`${t(WYPARCIE.gammaGstb)} \cdot ${tex(wynik.ciezar / WYPARCIE.gammaGstb, 2)}`, punkt: WYPARCIE.punkt },
  );

  return wynik;
}

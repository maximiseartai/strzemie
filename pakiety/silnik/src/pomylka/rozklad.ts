import { ROZRZUT_LABORATORIOW } from '../dane/rozrzut-laboratoriow.ts';
import type { NosnoscSposobu } from '../nieliniowa/osobno.ts';
import type { FazaBelki } from '../nieliniowa/po-peknieciu.ts';

export type SposobPekniecia = 'zginanie' | 'scinanie' | 'pekniecieBetonu' | 'osobnePrzesla';

export interface Rozklad {
  mediana: number;
  typowo: readonly [number, number];
  szeroko: readonly [number, number];
  bezOstrzezenia: number;
  podSwoimObciazeniem: number;
  udzial: Record<SposobPekniecia, number>;
  scinanieRazyPrzyScieciu: number | null;
}

interface Losowanie {
  mnoznik: number;
  sposob: SposobPekniecia;
  ostrzega: boolean;
  scinanieRazy: number;
}

const KWANTYLI = ROZRZUT_LABORATORIOW.zginanie.kwantyle.length;

const ROZCIAGANIE_BETONU_95 = 1.3;

const KWANTYL_95 = 1.645;

export function kwantylNormalny(p: number): number {
  const ogon = Math.min(p, 1 - p);
  const t = Math.sqrt(-2 * Math.log(ogon));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t ** 2) / (1 + 1.432788 * t + 0.189269 * t ** 2 + 0.001308 * t ** 3);

  return p < 0.5 ? -z : z;
}

const ROZCIAGANIE_BETONU = Array.from({ length: KWANTYLI }, (_, i) => Math.max(0, 1 + ((ROZCIAGANIE_BETONU_95 - 1) / KWANTYL_95) * kwantylNormalny((i + 0.5) / KWANTYLI)));

const przeskalowana = ({ mnoznik, ciezarWlasnyDoObciazen }: NosnoscSposobu, razy: number): number => (mnoznik === Infinity ? Infinity : Math.max(0, razy * mnoznik + (razy - 1) * ciezarWlasnyDoObciazen));

function zawalenie(fazy: readonly FazaBelki[], nrZginania: number, nrScinania: number): Losowanie {
  let nosi: Losowanie = { mnoznik: 0, sposob: 'zginanie', ostrzega: false, scinanieRazy: 1 };

  for (const [nr, { osobno: { zginanie, scinanie }, model }] of fazy.entries()) {
    const zeStrzemionami = model.sekcje.some((s) => s.strzemiona && scinanie.x >= s.odX && scinanie.x <= s.doX);
    const zginanieRazy = (zginanie.zbrojonyPoRozciaganej ? ROZRZUT_LABORATORIOW.zginanie.kwantyle : ROZCIAGANIE_BETONU)[nrZginania]!;
    const odZginania = przeskalowana(zginanie, zginanieRazy);
    const plynie = przeskalowana({ ...zginanie, mnoznik: zginanie.mnoznikPlyniecia }, zginanieRazy);
    const scinanieRazy = ROZRZUT_LABORATORIOW[zeStrzemionami ? 'scinanieZeStrzemionami' : 'scinanieBezStrzemion'].kwantyle[nrScinania]!;
    const odScinania = przeskalowana(scinanie, scinanieRazy);
    const scietaPierwsza = odScinania < odZginania;
    const mnoznik = scietaPierwsza ? odScinania : odZginania;

    if (mnoznik > nosi.mnoznik || nr === 0) {
      const odPretow: SposobPekniecia = zginanie.zbrojonyPoRozciaganej ? 'zginanie' : 'pekniecieBetonu';

      nosi = { mnoznik, sposob: scietaPierwsza ? 'scinanie' : nr > 0 ? 'osobnePrzesla' : odPretow, ostrzega: zginanie.plynelyPrety && (!scietaPierwsza || odScinania > plynie), scinanieRazy };
    }

    if (scietaPierwsza) break;
  }

  return nosi;
}

const DZIEWIEC_NA_DZIESIEC = [0.05, 0.95] as const;

const PRAWIE_WSZYSTKIE = [0.005, 0.995] as const;

export function rozkladZawalenia(fazy: readonly FazaBelki[]): Rozklad {
  const losowania = Array.from({ length: KWANTYLI ** 2 }, (_, i) => zawalenie(fazy, i % KWANTYLI, Math.floor(i / KWANTYLI)));
  const rosnaco = losowania.map((q) => q.mnoznik).toSorted((a, b) => a - b);
  const kwantyl = (p: number): number => rosnaco[Math.floor(p * rosnaco.length)]!;
  const czesc = (czy: (q: Losowanie) => boolean): number => losowania.filter(czy).length / losowania.length;
  const przyScieciu = losowania.flatMap((q) => (q.sposob === 'scinanie' && !q.ostrzega ? [q.scinanieRazy] : [])).toSorted((a, b) => a - b);
  const zakres = ([od, dokad]: readonly [number, number]) => [kwantyl(od), kwantyl(dokad)] as const;

  return {
    mediana: kwantyl(0.5), typowo: zakres(DZIEWIEC_NA_DZIESIEC), szeroko: zakres(PRAWIE_WSZYSTKIE), bezOstrzezenia: czesc((q) => !q.ostrzega), podSwoimObciazeniem: czesc((q) => q.mnoznik < 1),
    udzial: { zginanie: czesc((q) => q.sposob === 'zginanie'), scinanie: czesc((q) => q.sposob === 'scinanie'), pekniecieBetonu: czesc((q) => q.sposob === 'pekniecieBetonu'), osobnePrzesla: czesc((q) => q.sposob === 'osobnePrzesla') },
    scinanieRazyPrzyScieciu: przyScieciu[przyScieciu.length >> 1] ?? null,
  };
}

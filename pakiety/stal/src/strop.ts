import { najgorszyUkladStanu, type IdOddzialywania, type ParametryKombinacji, type Przypadek } from '@strzemie/silnik/wspolne';
import { CIEZAR_STALI_KNM3 } from './gatunki.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export interface PasStropu {
  rozstawM: number;
  staleKNm2: number;
  zmienneKNm2: number;
  kategoria: IdOddzialywania;
}

export interface ObciazenieBelki {
  ciezarBelkiKNm: number;
  staleKNm: number;
  zmienneKNm: number;
  mnozniki: { stale: number; zmienne: number };
  obliczenioweKNm: number;
  charakterystyczneKNm: number;
}

const PUSTA = new Float64Array(0);

const przypadek = (idObciazenia: string, dzialanie: IdOddzialywania): Przypadek =>
  ({ idObciazenia, dzialanie, przeslo: null, polozenie: null, sily: { M: PUSTA, V: PUSTA, T: PUSTA }, ugiecie: PUSTA, reakcje: [] });

export const ciezarBelkiKNm = ({ A }: Pick<PrzekrojDwuteowy, 'A'>): number => (A / 1e6) * CIEZAR_STALI_KNM3;

export function obciazenieBelki({ rozstawM, staleKNm2, zmienneKNm2, kategoria }: PasStropu, przekroj: PrzekrojDwuteowy, parametry: ParametryKombinacji): ObciazenieBelki {
  const ciezar = ciezarBelkiKNm(przekroj);
  const [staleKNm, zmienneKNm] = [ciezar + staleKNm2 * rozstawM, zmienneKNm2 * rozstawM];
  const { mnozniki: [stale = 1, zmienne = 0] } = najgorszyUkladStanu({ projekt: { parametry } }, [przypadek('stale', 'G'), przypadek('zmienne', kategoria)], 'sgn', [staleKNm, zmienneKNm]);

  return { ciezarBelkiKNm: ciezar, staleKNm, zmienneKNm, mnozniki: { stale, zmienne }, obliczenioweKNm: stale * staleKNm + zmienne * zmienneKNm, charakterystyczneKNm: staleKNm + zmienneKNm };
}

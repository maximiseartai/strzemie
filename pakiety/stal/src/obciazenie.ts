import { najgorszyUkladStanu, type IdOddzialywania, type ParametryKombinacji, type Przypadek } from '@strzemie/silnik/wspolne';
import { CIEZAR_STALI_KNM3 } from './gatunki.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export interface SkladnikObciazenia {
  dzialanie: IdOddzialywania;
  kNm: number;
}

export interface ObciazenieBelki {
  ciezarBelkiKNm: number;
  skladniki: readonly (SkladnikObciazenia & { mnoznik: number })[];
  staleKNm: number;
  zmienneKNm: number;
  obliczenioweKNm: number;
  charakterystyczneKNm: number;
}

const PUSTA = new Float64Array(0);

const przypadek = (idObciazenia: string, dzialanie: IdOddzialywania): Przypadek =>
  ({ idObciazenia, dzialanie, przeslo: null, polozenie: null, sily: { M: PUSTA, V: PUSTA, T: PUSTA }, ugiecie: PUSTA, reakcje: [] });

export const ciezarBelkiKNm = ({ A }: Pick<PrzekrojDwuteowy, 'A'>): number => (A / 1e6) * CIEZAR_STALI_KNM3;

export function obciazenieBelki(bezCiezaruBelki: readonly SkladnikObciazenia[], przekroj: PrzekrojDwuteowy, parametry: ParametryKombinacji): ObciazenieBelki {
  const ciezar = ciezarBelkiKNm(przekroj);
  const wszystkie: SkladnikObciazenia[] = [{ dzialanie: 'G', kNm: ciezar }, ...bezCiezaruBelki];
  const { mnozniki } = najgorszyUkladStanu({ projekt: { parametry } }, wszystkie.map((s, i) => przypadek(String(i), s.dzialanie)), 'sgn', wszystkie.map((s) => s.kNm));
  const skladniki = wszystkie.map((s, i) => ({ ...s, mnoznik: mnozniki[i]! }));
  const razem = (ktore: (s: SkladnikObciazenia) => boolean): number => skladniki.reduce((suma, s) => (ktore(s) ? suma + s.kNm : suma), 0);
  const [staleKNm, zmienneKNm] = [razem((s) => s.dzialanie === 'G'), razem((s) => s.dzialanie !== 'G')];

  return { ciezarBelkiKNm: ciezar, skladniki, staleKNm, zmienneKNm, obliczenioweKNm: skladniki.reduce((s, q) => s + q.mnoznik * q.kNm, 0), charakterystyczneKNm: staleKNm + zmienneKNm };
}

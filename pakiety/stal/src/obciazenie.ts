import { najgorszyUkladStanu, TABELA_ODDZIALYWAN, type IdOddzialywania, type ParametryKombinacji, type Przypadek } from '@strzemie/silnik/wspolne';
import type { StropNaBelce } from './belka.ts';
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

const W_BUDYNKU_PUBLICZNYM: ReadonlySet<IdOddzialywania> = new Set(['B', 'C', 'D']);

const DZIALA_NA_STROP: ReadonlySet<IdOddzialywania> = new Set(['A', 'B', 'C', 'D', 'E']);

export const jestPubliczne = (dzialanie: IdOddzialywania): boolean => W_BUDYNKU_PUBLICZNYM.has(dzialanie);

export function stropNaBelce(skladniki: readonly SkladnikObciazenia[]): StropNaBelce | undefined {
  if (!skladniki.some((s) => DZIALA_NA_STROP.has(s.dzialanie))) return undefined;

  return { publiczny: skladniki.some((s) => jestPubliczne(s.dzialanie)), prawieStaleKNm: skladniki.reduce((suma, s) => suma + (s.dzialanie === 'G' ? 1 : (TABELA_ODDZIALYWAN[s.dzialanie].psi?.psi2 ?? 0)) * s.kNm, 0) };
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

/**
 * Zestawy sił dla słupa i stopy: największa siła z towarzyszącym momentem i oba skrajne momenty z towarzyszącą siłą. Jedna liczba nie
 * wystarcza, bo mniejsza siła z większym momentem bywa gorsza. Układ wybiera ta sama funkcja silnika, która szuka kombinacji belki.
 */
import { najgorszyUkladStanu, nowyProjekt, zbudujModel, type Model, type Parametry, type Przypadek, type StanKombinacji } from '@strzemie/silnik';
import type { SilySztuki } from './sily.ts';
import type { Skladanie } from './schemat.ts';
import { pl } from '@strzemie/silnik/zapis';

export type IdZestawu = 'Nmax' | 'Mmax' | 'Mmin';

/**
 * Siły z jednego układu obciążeń, u góry i u dołu słupa albo stopy. Ściskanie dodatnie, kN i kNm. Moment w głowicy ma znak reakcji belki,
 * a na dole działa na stopę w tę samą stronę co siła pozioma.
 */
export interface ZestawSil {
  id: IdZestawu;
  nazwa: string;
  N: number;
  M: number;
  Ndol: number;
  Mdol: number;
  H: number;
  /** Pola, które w tym układzie działają. */
  pola: string[];
}

export const NAZWY_ZESTAWOW: Record<IdZestawu, string> = {
  Nmax: 'Największa siła i moment, który jej towarzyszy', Mmax: 'Największy moment i siła, która mu towarzyszy', Mmin: 'Najmniejszy moment i siła, która mu towarzyszy',
};

/** Kombinacje silnika pytają model tylko o współczynniki, więc jeden model na zestaw współczynników wystarcza. */
const modele = new WeakMap<Parametry, Model>();
function modelKombinacji(parametry: Parametry): Model {
  let model = modele.get(parametry);
  if (!model) modele.set(parametry, (model = zbudujModel({ ...nowyProjekt(), parametry })));
  return model;
}

const PUSTA = new Float64Array(0);
const przypadek = (idObciazenia: string, dzialanie: Przypadek['dzialanie']): Przypadek =>
  ({ idObciazenia, dzialanie, przeslo: null, polozenie: null, sily: { M: PUSTA, V: PUSTA, T: PUSTA }, ugiecie: PUSTA, reakcje: [] });

export const mnoznikiObliczeniowe = (parametry: Parametry, skutki: readonly { dzialanie: Przypadek['dzialanie']; wartosc: number }[]): Float64Array =>
  najgorszyUkladStanu(modelKombinacji(parametry), skutki.map((s, i) => przypadek(String(i), s.dzialanie)), 'sgn', skutki.map((s) => s.wartosc)).mnozniki;

/**
 * Bez momentu zostaje jeden zestaw, z największą siłą.
 * @param stan `sgn` = obliczeniowe, `charakterystyczna` do nacisku na grunt, `quasiStala` do pełzania
 */
export function zestawySil(przekroje: NonNullable<SilySztuki['przekroje']>, skladanie: Skladanie, parametry: Parametry, stan: StanKombinacji = 'sgn'): ZestawSil[] {
  const [gora, dol] = [przekroje.gora[skladanie], przekroje.dol[skladanie]];
  const klucze = [...gora.pola.keys()];
  const przypadki = [przypadek('stale', 'G'), ...klucze.map((k) => przypadek(k, gora.pola.get(k)!.dzialanie))];
  const wiersze = [{ gora: gora.stale, dol: dol.stale }, ...klucze.map((k) => ({ gora: gora.pola.get(k)!, dol: dol.pola.get(k)! }))];
  const model = modelKombinacji(parametry);
  const zestaw = (id: IdZestawu, skutek: (w: (typeof wiersze)[number]) => number): ZestawSil => {
    const { mnozniki } = najgorszyUkladStanu(model, przypadki, stan, wiersze.map(skutek));
    const razem = (co: (w: (typeof wiersze)[number]) => number) => wiersze.reduce((s, w, i) => s + mnozniki[i]! * co(w), 0);
    return {
      id, nazwa: NAZWY_ZESTAWOW[id], N: razem((w) => w.gora.R), M: razem((w) => w.gora.M), Ndol: razem((w) => w.dol.R), Mdol: razem((w) => w.dol.M), H: razem((w) => w.dol.H),
      pola: klucze.filter((_, i) => mnozniki[i + 1]! > 0),
    };
  };
  const zMomentem = wiersze.some((w) => Math.abs(w.gora.M) > 1e-9 || Math.abs(w.dol.M) > 1e-9);
  return [zestaw('Nmax', (w) => w.dol.R), ...(zMomentem ? [zestaw('Mmax', (w) => w.gora.M || w.dol.M), zestaw('Mmin', (w) => -(w.gora.M || w.dol.M))] : [])];
}

/** O ile suma największych reakcji zawyża siłę wobec jednego układu obciążeń. Obie obliczeniowe, u dołu, kN. */
export interface Zawyzenie {
  zajecia: number;
  uklad: number;
  /** 0,08 = zawyża o 8%. */
  udzial: number;
}

export function zawyzenie(przekroje: NonNullable<SilySztuki['przekroje']>, parametry: Parametry): Zawyzenie {
  const [zajecia, uklad] = (['zajecia', 'uklad'] as const).map((s) => zestawySil(przekroje, s, parametry)[0]!.Ndol) as [number, number];
  return { zajecia, uklad, udzial: uklad > 0 ? zajecia / uklad - 1 : 0 };
}

/** Jedno zdanie do pokazania przy słupie. */
export function zdanieZawyzenia({ zajecia, uklad, udzial }: Zawyzenie): string {
  const kN = (v: number) => `${pl(v)} kN`;
  if (Math.abs(udzial) < 0.005) return `Suma największych reakcji i jeden układ obciążeń dają tyle samo: ${kN(zajecia)}.`;
  return `Suma największych reakcji to ${kN(zajecia)}, ale nie występują one naraz. Z jednego układu obciążeń wychodzi ${kN(uklad)}, więc suma ${udzial > 0 ? 'zawyża' : 'zaniża'} siłę o ${pl(Math.abs(udzial) * 100, udzial < 0.095 ? 1 : 0)}%.`;
}

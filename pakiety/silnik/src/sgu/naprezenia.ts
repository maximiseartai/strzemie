/**
 * Ograniczenie naprężeń, 7.2. Polski załącznik podnosi k1 z 0,6 na 1,0, pozostałe współczynniki są zalecane.
 * Naprężenie w betonie sprawdzamy bez pełzania, bo wtedy jest największe, a w stali po pełzaniu,
 * bo miękki beton skraca ramię sił i dociąża pręty.
 */
import type { Model, Sekcja } from '../model.ts';
import { odpowiedz, plaszczyznaFazyI } from './odpowiedz.ts';
import { odksztalcenie } from './rownowaga.ts';

export const K_NAPREZEN = {
  /** Beton, kombinacja charakterystyczna, klasy XD, XF i XS. */
  k1: 1,
  /** Beton, kombinacja prawie stała: do tej granicy pełzanie jest liniowe. */
  k2: 0.45,
  /** Stal, kombinacja charakterystyczna. */
  k3: 0.8,
} as const;

export interface NaprezeniaUzytkowe {
  /** Największe ściskanie betonu, MPa, dodatnie. */
  sigmaC: number;
  /** Rozciąganie skrajnego pręta, MPa. */
  sigmaS: number;
}

export interface NaprezeniaWFazie extends NaprezeniaUzytkowe {
  readonly faza: { readonly x: number; readonly I: number; readonly d1: number; readonly saPrety: boolean } | null;
}

/**
 * Naprężenia w przekroju przez rysę, a przed zarysowaniem w przekroju sprowadzonym.
 * @param M kNm
 * @param zarysowany decyduje największy moment w historii, nie `M`
 */
export function naprezeniaUzytkowe(
  model: Model, sekcja: Sekcja, M: number, alfaE: number, zarysowany: boolean,
): NaprezeniaWFazie {
  const o = odpowiedz(model, sekcja, M < 0 ? 'gora' : 'dol', { rodzaj: 'liniowe', alfaE });
  const moment = Math.abs(M) * 1e6;
  const { h, prety } = o.przekroj;
  const p = zarysowany ? o.wRysie(moment) : plaszczyznaFazyI(o, moment);
  const yPreta = prety.reduce((m, { y }) => Math.min(m, y), Infinity);
  const sigmaC = Math.max(0, -odksztalcenie(p, h) * o.Ec);
  const sigmaS = prety.length > 0 ? Math.max(0, odksztalcenie(p, yPreta) * o.Ec * alfaE) : 0;
  const x = h - p.eps0 / p.kappa;
  const faza = p.kappa > 0 ? { x, I: moment / (o.Ec * p.kappa) / 1e4, d1: h - yPreta, saPrety: prety.length > 0 } : null;

  return { sigmaC, sigmaS, faza };
}

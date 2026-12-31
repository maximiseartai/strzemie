/** Czy ktoś, kto wskazał miejsce pęknięcia, miał rację. Zasady: research/15-animacja-zniszczenia.md, rozdział 7. */
import type { Model } from '../model.ts';
import type { Proba, Tablica } from '../wyniki.ts';
import { sekcjaW, wartosc } from './wspolne.ts';

/** `tutaj` = tam pękła, `takze` = mogła pęknąć równie dobrze, `obok` = gdzie indziej. */
export type Trafienie = 'tutaj' | 'takze' | 'obok';

/** Od takiej części największego skutku o miejscu decyduje już przypadek, a nie obliczenia. */
const PRAWIE_TYLE_SAMO = 0.97;

export function trafienie(model: Model, proba: Proba, x: number): Trafienie {
  const { zniszczenie: z } = proba;
  const xp = z.rodzaj === 'rysaUkosna' ? z.xSrodka : z.x;
  if (Math.abs(x - xp) <= model.geometria.h / 2000) return 'tutaj';
  const [a, b] = z.rodzaj === 'rysaUkosna' ? [z.x1, z.x2] : z.rodzaj === 'rysaSpiralna' ? [z.odX, z.doX] : [xp, xp];
  if (x >= Math.min(a, b) && x <= Math.max(a, b)) return 'tutaj';

  const { x: stacje, sily: { M, V, T } } = proba.kroki.at(-1)!.pola;
  /** Siła w miejscu `v`. Na skoku ta większa, bo to ona decyduje. */
  const w = (t: Tablica, v: number) => {
    const [l, p] = [wartosc(stacje, t, v, 'lewa'), wartosc(stacje, t, v, 'prawa')];
    return Math.abs(l) > Math.abs(p) ? l : p;
  };
  const prawieTyle = (t: Tablica, znak: boolean) =>
    Math.abs(w(t, x)) >= PRAWIE_TYLE_SAMO * Math.abs(w(t, xp)) && (!znak || Math.sign(w(t, x)) === Math.sign(w(t, xp)));
  const [tu, tam] = [sekcjaW(model, x), sekcjaW(model, xp)];
  const teSamePrety = tu.prety.length === tam.prety.length && tu.prety.every((p, i) => p.y === tam.prety[i]!.y && p.As === tam.prety[i]!.As);
  const teSameStrzemiona = tu.strzemiona?.Asw === tam.strzemiona?.Asw && tu.strzemiona?.rozstaw === tam.strzemiona?.rozstaw;
  const takSamo = z.rodzaj === 'rysaUkosna' ? prawieTyle(V, false) && teSameStrzemiona
    : z.rodzaj === 'rysaSpiralna' ? prawieTyle(T, false) && prawieTyle(V, false) && teSameStrzemiona
      : prawieTyle(M, true);
  return takSamo && teSamePrety ? 'takze' : 'obok';
}

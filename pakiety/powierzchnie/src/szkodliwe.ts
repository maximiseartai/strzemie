/**
 * Układy obciążeń, które mogą decydować, gdy przypadków zmiennych jest za dużo, żeby wypisać wszystkie. W każdym wierzchołku i w każdym
 * kierunku biorą udział tylko te obciążenia, które tam szkodzą, tak jak w belce. Zostają różne układy, a każdy liczy się potem od nowa.
 */
import { wyborSzkodliwych } from '@strzemie/silnik';
import { stanPlyty } from './plyta.ts';
import { policz } from './policz.ts';
import type { Powierzchnia } from './schemat.ts';
import { stanTarczy } from './tarcza.ts';

/** Kierunki, w których szukamy największego i najmniejszego momentu albo naprężenia, stopnie od osi x. */
const KIERUNKI = [0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5];

/**
 * Wagi trzech składowych (x, y, xy): moment w każdym kierunku, to, co dostają pręty, czyli składowa razem ze skręcaniem albo ścinaniem, i samo
 * ścinanie, które miażdży beton. Każda też ze znakiem przeciwnym.
 */
const WAGI = [
  ...KIERUNKI.map((kat) => { const [c, s] = [Math.cos((kat * Math.PI) / 180), Math.sin((kat * Math.PI) / 180)]; return [c * c, s * s, 2 * s * c]; }),
  ...[1, -1].flatMap((t) => [[1, 0, t], [0, 1, t]]), [0, 0, 1],
].flatMap((w) => [w, w.map((v) => -v)]) as [number, number, number][];

/** Gdy któryś z wybranych układów daje w danym miejscu co najmniej tyle najgorszego skutku, to miejsce nie potrzebuje własnego. */
const BLISKO = 0.99;

/**
 * Mnożniki przypadków, każdy układ raz. Puste, gdy powierzchnia nie stoi.
 * Wybór zakłada, że skutki się sumują, więc płyta trzyma się tu podpór w obie strony. Uniesienie policzy dopiero `stanPlyty` gotowego układu.
 * @param stale które przypadki są stałe. Pochodzą z jednego źródła, więc mnoży je jeden współczynnik
 * @param zmienne numery przypadków zmiennych
 */
export function ukladySzkodliwe(p: Powierzchnia, stale: readonly number[], zmienne: readonly number[]): number[][] {
  const w = policz(p.praca === 'plyta' ? { ...p, podpory: p.podpory.map((v) => ('tylkoDociska' in v ? { ...v, tylkoDociska: false } : v)) } : p);
  if (!w.ok) return [];
  const grupy = [stale, ...zmienne.map((i) => [i])];
  const pola = grupy.map((g) => {
    const mnozniki = p.przypadki.map((_, i) => (g.includes(i) ? 1 : 0));
    return w.praca === 'plyta' ? stanPlyty(w, mnozniki).momenty : stanTarczy(w, mnozniki).naprezenia;
  });
  const wybor = wyborSzkodliwych(['G', ...zmienne.map((i) => p.przypadki[i]!.dzialanie)], p.parametry);
  const uklady: Float64Array[] = [];
  const skutki = new Float64Array(grupy.length);
  const skutek = (m: Float64Array) => { let s = 0; for (let k = 0; k < skutki.length; k++) s += m[k]! * skutki[k]!; return s; };
  for (let i = 0; i < w.siatka.wierzcholki; i++) for (const [x, y, xy] of WAGI) {
    pola.forEach((f, k) => { skutki[k] = x * f[3 * i]! + y * f[3 * i + 1]! + xy * f[3 * i + 2]!; });
    const m = wybor(skutki);
    const najgorszy = skutek(m);
    if (najgorszy > 0 && !uklady.some((u) => skutek(u) >= BLISKO * najgorszy)) uklady.push(m);
  }
  return uklady.map((m) => p.przypadki.map((_, i) => m[grupy.findIndex((g) => g.includes(i))] ?? 0));
}

/** Co leży pod kursorem na wykresie obwiedni: pręt, miejsce na nim i strona, czyli największa albo najmniejsza wartość. */
import type { Uklad } from '@strzemie/uklady';
import type { Kamera, Px } from '../kamera/rzut.ts';
import type { Obwiednie, Wielkosc, Wskazane } from './obwiednia.ts';
import { ukladPreta } from './wykres.ts';

/** Tyle za największą rzędną kursor jest jeszcze na wykresie, px. */
const ZAPAS = 14;
/** Bliżej osi pręta nie widać, o którą stronę wykresu chodzi, więc wygrywa większa wartość. */
const NA_OSI = 5;
/** Do podpisanej wartości kursor się przyciąga, więc dymek mówi to samo co podpis. */
const PRZYCIAGA = 12;

/** @param wysokosc największa rzędna na tym rysunku, px */
export function wskaz(u: Uklad, o: Obwiednie, k: Kamera, [x, y]: Px, co: Wielkosc, wysokosc: number): Wskazane | null {
  let naj: { nr: number; t: number; bok: number; ile: number } | null = null;
  u.prety.forEach((_, nr) => {
    const { L, punkt, wPoprzek } = ukladPreta(u, k, nr, co, 0, 0);
    const [[ax, ay], [bx, by]] = [punkt(0, 0).stopa, punkt(L, 0).stopa];
    const d2 = (bx - ax) ** 2 + (by - ay) ** 2;
    if (d2 < 1) return;
    const t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / d2;
    const poza = Math.max(0, -t, t - 1) * Math.sqrt(d2);
    const wzdluz = Math.min(Math.max(t, 0), 1);
    const bok = (x - (ax + (bx - ax) * wzdluz)) * wPoprzek[0] + (y - (ay + (by - ay) * wzdluz)) * wPoprzek[1];
    const ile = Math.abs(bok) + 3 * poza;
    if (poza < PRZYCIAGA && Math.abs(bok) <= wysokosc + ZAPAS && (!naj || ile < naj.ile)) naj = { nr, t: wzdluz, bok, ile };
  });
  // TypeScript nie widzi przypisania w pętli.
  const w = naj as { nr: number; t: number; bok: number; ile: number } | null;
  if (!w) return null;
  const { L, punkt } = ukladPreta(u, k, w.nr, co, 0, 0);
  const [a, b] = [punkt(0, 0).stopa, punkt(L, 0).stopa];
  const px = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const blisko = o.podpisy[co].filter((p) => p.nr === w.nr && Math.abs(p.x / L - w.t) * px < PRZYCIAGA).sort((p, q) => Math.abs(p.x / L - w.t) - Math.abs(q.x / L - w.t))[0];
  const gdzie = blisko?.x ?? w.t * L;
  const { x: stacje, sily } = o.prety[w.nr]!;
  let i = 0;
  while (i < stacje.length - 1 && stacje[i]! < gdzie) i++;
  const znak = Math.abs(w.bok) < NA_OSI ? (Math.abs(sily[co]!.min[i]!) > Math.abs(sily[co]!.max[i]!) ? -1 : 1) : w.bok > 0 ? 1 : -1;
  return { pret: u.prety[w.nr]!.id, x: gdzie, znak, co };
}

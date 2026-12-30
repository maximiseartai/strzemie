/**
 * Linia ugięcia belki jednym wzorem, z nawiasami Clebscha: ⟨x − a⟩ⁿ jest zerem przed miejscem a, a za nim zwykłą potęgą. Dzięki temu całe
 * obciążenie mieści się w jednym równaniu, a po dwóch całkowaniach zostają tylko dwie stałe.
 */
import { przedzialyPreta, RUCHY, type Rachunek } from '@strzemie/uklady';
import { trzyma } from '@strzemie/silnik';
import { tex4 } from './zapis.ts';

/** Siła, moment albo obciążenie, które zaczyna działać w miejscu `a`. */
export interface WyrazClebscha {
  /** m od początku belki. */
  a: number;
  /** 0 = moment, 1 = siła, 2 = obciążenie równomierne, 3 = przyrost obciążenia na metr. */
  stopien: number;
  /** Ze znakiem, z jakim wchodzi do M(x): reakcja w górę dodatnia, siła w dół ujemna. */
  wartosc: number;
}

export interface LiniaUgiecia {
  EI: number;
  wyrazy: WyrazClebscha[];
  /** EI razy obrót i ugięcie na początku belki. */
  C: number;
  D: number;
  /** Miejsca, w których ugięcie albo obrót jest znany, bo stoi tam podpora. */
  warunki: { x: number; co: 'ugiecie' | 'obrot' }[];
}

const silnia = (n: number): number => (n < 2 ? 1 : n * silnia(n - 1));

/** null = to nie jest prosta belka o stałej sztywności bez przegubów. Przegub załamuje linię ugięcia i dokłada nową stałą. */
export function liniaUgiecia(r: Rachunek): LiniaUgiecia | null {
  const { model } = r.wynik;
  const { prety, uklad } = model;
  const EI = 1 / prety[0]!.podatnosc.c11;
  const prosta = prety.every((p, i) => p.osie[0]! > 1 - 1e-9 && (i === 0 || prety[i - 1]!.do === p.od) && Math.abs(p.podatnosc.c11 * EI - 1) < 1e-9 && p.konce.every((k) => k === Infinity));
  if (!prosta || r.wynik.obciazenia.przypadki.some((q, c) => r.mnozniki[c] !== 0 && q.prety.some((p) => p !== null && p.krzywizna !== 0))) return null;
  const wyrazy: WyrazClebscha[] = [];
  let poprzedni = new Float64Array(4);
  let droga = 0;
  let od = 0;
  const najwieksza = Math.max(1e-9, ...prety.flatMap((p) => przedzialyPreta(r.wynik, r.stan, p.nr, 'M').flatMap(({ od: a, do: b, a: w }) => [...w].slice(0, 4).map((v, k) => Math.abs(v) * (b - a) ** k))));
  for (const p of prety) {
    for (const q of przedzialyPreta(r.wynik, r.stan, p.nr, 'M')) {
      const a = droga + q.od;
      const d = a - od;
      // Poprzedni wzór przedłużony do tego miejsca. Różnica to siły, które tu dochodzą.
      const [m0, m1, m2, m3] = poprzedni as unknown as [number, number, number, number];
      const dalej = [m0 + d * (m1 + d * (m2 + d * m3)), m1 + d * (2 * m2 + 3 * d * m3), m2 + 3 * d * m3, m3];
      dalej.forEach((v, k) => {
        const zmiana = q.a[k]! - v;
        if (Math.abs(zmiana) * (q.do - q.od) ** k > 1e-7 * najwieksza) wyrazy.push({ a, stopien: k, wartosc: zmiana * silnia(k) });
      });
      poprzedni = Float64Array.from(q.a.subarray(0, 4));
      od = a;
    }
    droga += p.L;
  }
  const w0 = przedzialyPreta(r.wynik, r.stan, 0, 'w')[0]!.a;
  const warunki = uklad.wezly.flatMap((w) => {
    const x = w.x - uklad.wezly[prety[0]!.od]!.x;
    return w.podpora ? [...(trzyma(w.podpora.wiezy.y) && typeof w.podpora.wiezy.y !== 'object' ? [{ x, co: 'ugiecie' as const }] : []), ...(w.podpora.wiezy[RUCHY[5]] === 'zablokowany' ? [{ x, co: 'obrot' as const }] : [])] : [];
  }).toSorted((a, b) => a.x - b.x);
  return { EI, wyrazy, C: EI * w0[1]!, D: EI * w0[0]!, warunki };
}

/** Wartość po tylu całkowaniach: 0 = moment, kNm, 1 = obrót, 2 = ugięcie w dół, oba razem z EI. */
export function zeWzoru({ wyrazy, C, D }: LiniaUgiecia, x: number, calkowania: 0 | 1 | 2): number {
  const suma = wyrazy.reduce((s, { a, stopien, wartosc }) => (x < a ? s : s + (wartosc * (x - a) ** (stopien + calkowania)) / silnia(stopien + calkowania)), 0);
  return calkowania === 0 ? suma : calkowania === 1 ? C - suma : D + C * x - suma;
}

/** Ten sam wzór w LaTeX-u. */
export function wzorLinii({ wyrazy, C, D }: LiniaUgiecia, calkowania: 0 | 1 | 2): string {
  const czlony: { znak: 1 | -1; tekst: string }[] = [];
  const pylek = 1e-7 * Math.max(Math.abs(C), Math.abs(D), 1e-3);
  if (calkowania === 2 && Math.abs(D) > pylek) czlony.push({ znak: D < 0 ? -1 : 1, tekst: tex4(Math.abs(D)) });
  if (calkowania > 0 && Math.abs(C) > pylek) czlony.push({ znak: C < 0 ? -1 : 1, tekst: `${tex4(Math.abs(C))}${calkowania === 2 ? '\\,x' : ''}` });
  for (const { a, stopien, wartosc } of wyrazy) {
    const n = stopien + calkowania;
    const wsp = silnia(n) === 1 ? tex4(Math.abs(wartosc)) : `\\frac{${tex4(Math.abs(wartosc))}}{${silnia(n)}}`;
    const nawias = a < 1e-9 ? 'x' : `\\langle x - ${tex4(a)} \\rangle`;
    czlony.push({ znak: (wartosc < 0 ? -1 : 1) * (calkowania === 0 ? 1 : -1) as 1 | -1, tekst: n === 0 ? (a < 1e-9 ? wsp : `${wsp}\\,${nawias}^0`) : `${wsp}\\,${nawias}${n === 1 ? '' : `^{${n}}`}` });
  }
  return czlony.map(({ znak, tekst }, i) => `${znak < 0 ? '-' : i > 0 ? '+' : ''} ${tekst}`).join(' ').trim() || '0';
}

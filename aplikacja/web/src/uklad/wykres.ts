/** Wykres sił narysowany na pręcie. Moment leży po stronie rozciąganej, tak jak na zajęciach. */
import { osiePreta, przedzialyPreta, skrajne, wartosc, wiersz, type Policzony, type Stan, type Uklad } from '@strzemie/uklady';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { rzut, rzutKierunku, type Kamera, type Px } from './kamera.ts';
import { konce, miedzy } from '@strzemie/edycja/uklad';
import { bezZer } from './rozmieszczenie.ts';
import type { Najwieksza, Obliczona, Wielkosc } from './wynik.ts';

type Skladowa = Parameters<typeof przedzialyPreta>[3];

/** Wartość w `ile + 1` równych odstępach. */
export function naDlugosci(wynik: Policzony, stan: Stan, nr: number, co: Skladowa, ile: number): Float64Array {
  const L = wynik.model.prety[nr]!.L;
  const odcinki = przedzialyPreta(wynik, stan, nr, co);
  let j = 0;
  return Float64Array.from({ length: ile + 1 }, (_, i) => {
    const x = (L * i) / ile;
    while (j < odcinki.length - 1 && x > odcinki[j]!.do) j++;
    return wartosc(odcinki[j]!.a, x - odcinki[j]!.od);
  });
}

export interface WykresNaPrecie {
  pret: string;
  d: string;
  podpisy: { x: number; y: number; tekst: string; kotwica: 'start' | 'middle' | 'end' }[];
}

const NA_PRZEDZIAL = 12;
/** Mniejszych wartości nie podpisujemy, bo na wykresie i tak ich nie widać. */
const NIEWIDOCZNE = 0.02;

/**
 * @param wysokosc największa rzędna, px
 * @param podpisy `najwieksza` na każdym pręcie albo `wszystkie`, czyli też na końcach
 */
export function wykresPretow(u: Uklad, w: Obliczona, k: Kamera, co: Wielkosc, wysokosc: number, podpisy: 'najwieksza' | 'wszystkie'): WykresNaPrecie[] {
  const naj = Math.abs(w.naj[co].wartosc);
  if (naj < 1e-6) return [];
  const E = rzut(k);
  const wykresy = u.prety.map((p, nr): WykresNaPrecie & { wagi: number[] } => {
    const [A, B] = konce(u, p);
    const { L, osie } = osiePreta(A, B, p.obrot);
    const skladowa = wPlaszczyznie(w, nr, co);
    const os = wiersz(osie, skladowa === 'M' || skladowa === 'V' || skladowa === 'N' ? 1 : 2);
    const [ex, ey] = rzutKierunku({ ...k, s: 1 }, { x: os[0], y: os[1], z: os[2] });
    // Dodatni moment rozciąga dół przekroju, a w bok stronę patrzącego.
    const znak = skladowa === 'M' ? -1 : 1;
    const punkt = (x: number, v: number): [Px, Px] => {
      const [px, py] = E(miedzy(A, B, x / L));
      const h = (znak * v * wysokosc) / naj;
      return [[px, py], [px + ex * h, py + ey * h]];
    };
    const odcinki = przedzialyPreta(w.policzony, w.teraz, nr, skladowa);
    const linia = odcinki.flatMap((q) => Array.from({ length: NA_PRZEDZIAL + 1 }, (_, i) => { const t = ((q.do - q.od) * i) / NA_PRZEDZIAL; return punkt(q.od + t, wartosc(q.a, t))[1]; }));
    const [poczatek, koniec] = [punkt(0, 0)[0], punkt(L, 0)[0]];
    const d = `M${[poczatek, ...linia, koniec].map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
    const dlugosc = Math.hypot(koniec[0] - poczatek[0], koniec[1] - poczatek[1]);
    if (dlugosc < 40) return { pret: p.id, d, podpisy: [], wagi: [] };
    const { min, max } = skrajne(w.policzony, w.teraz, nr, skladowa);
    const naj1 = Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min : max;
    const [q0, qn] = [odcinki[0]!, odcinki.at(-1)!];
    // Stała wartość ma jeden podpis, w połowie pręta.
    const stala = max.wartosc - min.wartosc < 0.01 * naj;
    const kandydaci = stala ? [{ x: L / 2, wartosc: naj1.wartosc }] : podpisy === 'najwieksza' ? [naj1] : [naj1, { x: 0, wartosc: wartosc(q0.a, 0) }, { x: L, wartosc: wartosc(qn.a, qn.do - qn.od) }, naj1 === min ? max : min];
    const zajete: Px[] = [];
    const gotowe = kandydaci.flatMap(({ x, wartosc: v }) => {
        if (Math.abs(v) < NIEWIDOCZNE * naj) return [];
        const [stopa, szczyt] = punkt(x, v);
        const [dx, dy] = [szczyt[0] - stopa[0], szczyt[1] - stopa[1]];
        const h = Math.hypot(dx, dy) || 1;
        // Na końcu pręta podpis odsuwa się od węzła, żeby dwa pręty z jednego naroża nie pisały w tym samym miejscu.
        const [wx, wy] = [(koniec[0] - poczatek[0]) / dlugosc, (koniec[1] - poczatek[1]) / dlugosc];
        const cofnij = x < 1e-6 ? 14 : x > L - 1e-6 ? -14 : 0;
        const [tx, ty] = [szczyt[0] + (dx / h) * 11 + wx * cofnij, szczyt[1] + (dy / h) * 11 + wy * cofnij + 4];
        if (zajete.some(([a, b]) => Math.abs(a - tx) < 36 && Math.abs(b - ty) < 15)) return [];
        zajete.push([tx, ty]);
        // Strona wykresu momentu mówi, co jest rozciągane, więc znak byłby drugi raz tym samym.
        return [{ waga: Math.abs(v), podpis: { x: tx, y: ty, tekst: bezZer(co === 'M' ? Math.abs(v) : v, 1), kotwica: dx / h > 0.5 ? 'start' as const : dx / h < -0.5 ? 'end' as const : 'middle' as const } }];
      });
    return { pret: p.id, d, podpisy: gotowe.map((g) => g.podpis), wagi: gotowe.map((g) => g.waga) };
  });
  // Tam, gdzie spotykają się pręty, podpisy wchodziłyby na siebie. Zostaje większa wartość.
  const wszystkie = wykresy.flatMap((w) => w.podpisy.map((q, i) => ({ q, waga: w.wagi[i]!, pole: poleTekstu(q) }))).sort((a, b) => b.waga - a.waga);
  const zostaja = new Set<unknown>();
  const zajete: ReturnType<typeof poleTekstu>[] = [];
  for (const { q, pole } of wszystkie) {
    if (zajete.some((z) => pole.x0 < z.x1 && pole.x1 > z.x0 && pole.y0 < z.y1 && pole.y1 > z.y0)) continue;
    zajete.push(pole);
    zostaja.add(q);
  }
  return wykresy.map(({ pret, d, podpisy: p }) => ({ pret, d, podpisy: p.filter((q) => zostaja.has(q)) }));
}
function poleTekstu({ x, y, tekst, kotwica }: WykresNaPrecie['podpisy'][number]): { x0: number; x1: number; y0: number; y1: number } {
  const szer = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'start' ? x : kotwica === 'end' ? x - szer : x - szer / 2;
  return { x0: x0 - 2, x1: x0 + szer + 2, y0: y - 12, y1: y + 3 };
}
const f = (v: number): number => Math.round(v * 10) / 10;

/** W ramie przestrzennej pręt zgina się w dwóch płaszczyznach. Rysujemy tę, w której bardziej. */
function wPlaszczyznie(w: Obliczona, nr: number, co: Wielkosc): Skladowa {
  if (co === 'N') return 'N';
  const [pion, bok]: [Skladowa, Skladowa] = co === 'M' ? ['M', 'Mbok'] : ['V', 'Vbok'];
  const naj = (s: Skladowa) => { const { min, max } = skrajne(w.policzony, w.teraz, nr, s); return Math.max(-min.wartosc, max.wartosc); };
  return naj(bok) > 1.05 * naj(pion) ? bok : pion;
}

/** Trzy siły zaznaczonego pręta, każda największa na jego długości. */
export function silyPreta(w: Obliczona, nr: number): Record<Wielkosc, Najwieksza['wartosc']> {
  const naj = (s: Skladowa) => { const { min, max } = skrajne(w.policzony, w.teraz, nr, s); return Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min.wartosc : max.wartosc; };
  return { M: Math.abs(naj(wPlaszczyznie(w, nr, 'M'))), V: Math.abs(naj(wPlaszczyznie(w, nr, 'V'))), N: naj('N') };
}

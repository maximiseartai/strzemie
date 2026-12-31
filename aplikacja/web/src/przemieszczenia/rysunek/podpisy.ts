/** Liczby na rysunku: gdzie stają, żeby nie leżały na sobie ani na wykresie. */
import type { Policzony, Stan } from '@strzemie/uklady';
import { PISMO, szerokoscTekstu } from '../../ui/etykiety.ts';
import { najwieksza, naWykresie, pretNaEkranie, rzedne, type Punkt, type Rzut, type WielkoscWykresu } from './geometria.ts';

export interface PodpisRysunku {
  x: number;
  y: number;
  tekst: string;
  kotwica: 'start' | 'middle' | 'end';
}

export interface PodpisDoRozstawienia {
  podpis: PodpisRysunku;
  kierunek: Punkt;
  przesuniecia?: readonly (readonly [number, number])[] | undefined;
}

interface Prostokat { x1: number; x2: number; y1: number; y2: number }

const prostokat = ({ x, y, tekst, kotwica }: PodpisRysunku): Prostokat => {
  const s = szerokoscTekstu(tekst, PISMO);
  const x1 = kotwica === 'start' ? x : kotwica === 'end' ? x - s : x - s / 2;

  return { x1: x1 - 2, x2: x1 + s + 2, y1: y - PISMO + 2, y2: y + 3 };
};

const naSobie = (a: Prostokat, b: Prostokat): boolean => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

/** Podpis odsunięty od punktu w stronę `kierunek`. */
export function przyPunkcie([x, y]: Punkt, [dx, dy]: Punkt, tekst: string, odstep = 6): PodpisRysunku {
  const bok = Math.abs(dx) > 0.5;

  return { x: x + dx * odstep, y: bok ? y + dy * odstep + 4 : dy < 0 ? y - odstep : y + odstep + PISMO - 3, tekst, kotwica: bok ? (dx > 0 ? 'start' : 'end') : 'middle' };
}

export type Odcinek = readonly [Punkt, Punkt];

/** Czy odcinek przechodzi przez prostokąt. Prostokąt zwęża przedział odcinka, który w nim leży. */
function przecina({ x1, x2, y1, y2 }: Prostokat, [[ax, ay], [bx, by]]: Odcinek): boolean {
  let [t0, t1] = [0, 1];

  for (const [p, d, od, dokad] of [[ax, bx - ax, x1, x2], [ay, by - ay, y1, y2]] as const) {
    if (Math.abs(d) < 1e-9) { if (p < od || p > dokad) return false; continue; }

    const [u, v] = [(od - p) / d, (dokad - p) / d];
    [t0, t1] = [Math.max(t0, Math.min(u, v)), Math.min(t1, Math.max(u, v))];
  }

  return t0 < t1;
}

/** Przesunięcia próbowane po kolei, px: wzdłuż kierunku podpisu i w poprzek. */
const PROBY = [[0, 0], [0, 12], [0, -12], [8, 0], [14, 0], [8, 14], [8, -14], [22, 0], [14, 20], [14, -20], [30, 0]] as const;

export const WZDLUZ_PASMA = [[0, 0], [0, 32], [0, -32], [0, 48], [0, -48], [0, 72], [0, -72]] as const;

/** Rozsuwa podpisy, które zachodzą na siebie albo na pręty. Ten sam tekst w tym samym miejscu zostaje raz, a czego nie da się odsunąć, tego nie ma. */
export function rozstaw(podpisy: readonly PodpisDoRozstawienia[], prety: readonly Odcinek[] = [], kolka: readonly Punkt[] = []): PodpisRysunku[] {
  const pola: Prostokat[] = kolka.map(([x, y]) => ({ x1: x - 9, x2: x + 9, y1: y - 9, y2: y + 9 }));
  const wynik: PodpisRysunku[] = [];

  for (const { podpis, kierunek: [dx, dy], przesuniecia = PROBY } of podpisy) {
    if (wynik.some((q) => q.tekst === podpis.tekst && Math.hypot(q.x - podpis.x, q.y - podpis.y) < 26)) continue;
    const proby = przesuniecia.map(([w, p]) => ({ ...podpis, x: podpis.x + dx * w - dy * p, y: podpis.y + dy * w + dx * p }));
    const wolny = (q: PodpisRysunku) => !pola.some((r) => naSobie(r, prostokat(q)));
    // Lepiej, gdy liczba przetnie pręt, niż gdy jej nie ma.
    const wolne = proby.find((q) => wolny(q) && !prety.some((r) => przecina(prostokat(q), r))) ?? proby.find(wolny);

    if (!wolne) continue;
    pola.push(prostokat(wolne));
    wynik.push(wolne);
  }

  return wynik;
}

/** Rzędne w punktach charakterystycznych całego układu. Moment bez znaku, bo mówi o nim strona, a siły ze znakiem. */
export function podpisyWykresu(wynik: Policzony, stan: Stan, wielkosc: WielkoscWykresu, rzut: Rzut, pxNaJednostke: number, zapis: (v: number) => string, kolka: readonly Punkt[] = []): PodpisRysunku[] {
  const naj = najwieksza(wynik, stan, wielkosc);

  if (naj === 0) return [];

  const kandydaci = wynik.model.prety.flatMap((_, nr) => {
    const p = pretNaEkranie(wynik.model.uklad, nr, rzut);

    return rzedne(wynik, stan, nr, wielkosc).filter((r) => Math.abs(r.wartosc) > 1e-4 * naj).map((r) => {
      const [punkt, os] = [naWykresie(p, r.x, r.wartosc, wielkosc, pxNaJednostke), naWykresie(p, r.x, 0, wielkosc, pxNaJednostke)];
      const d = Math.hypot(punkt[0] - os[0], punkt[1] - os[1]);
      const znak = Math.sign(r.wartosc) * (wielkosc === 'M' ? 1 : -1);
      const kierunek: Punkt = d < 1 ? [p.dol[0] * znak, p.dol[1] * znak] : [(punkt[0] - os[0]) / d, (punkt[1] - os[1]) / d];

      return { waga: Math.abs(r.wartosc) + (r.ekstremum ? 1e-3 * naj : 0), kierunek, podpis: przyPunkcie(punkt, kierunek, zapis(wielkosc === 'M' ? Math.abs(r.wartosc) : r.wartosc)) };
    });
  });

  // Największe mają pierwszeństwo, gdy brakuje miejsca.
  const prety = wynik.model.prety.map((_, nr): Odcinek => { const p = pretNaEkranie(wynik.model.uklad, nr, rzut);

 return [p.a, p.b]; });

  return rozstaw(kandydaci.sort((a, b) => b.waga - a.waga), prety, kolka);
}

/** Co rysuje każdy wykres. Jedyne miejsce, które wie, z których tablic analizy bierze się M, V, T i ugięcie. */
import type { Analiza, IdStanu, Tablica } from '@strzemie/silnik';
import type { Wielkosc } from '../format.ts';
import type { WielkoscWykresu } from '../stan/widok.ts';

export interface DaneWykresu {
  wielkosc: WielkoscWykresu;
  x: Tablica;
  /** Skutek obciążenia. Poza obwiednią `min` i `max` to ta sama tablica. */
  min: Tablica;
  max: Tablica;
  obwiednia: boolean;
  /** Obwiednia momentów przesunięta o a_l. */
  przesunieta: { min: Tablica; max: Tablica } | null;
  /** Nośność lub granica po dodatniej i po ujemnej stronie, obie zapisane jako liczby dodatnie. */
  granicaPlus: Tablica | null;
  granicaMinus: Tablica | null;
  /** Skutek porównywany z nośnością, bez znaku, gdy norma zmniejsza go względem wykresu. Dotyczy ścinania przy podporze. */
  zredukowany: Tablica | null;
}

export interface OpisWielkosci {
  symbol: string;
  nazwa: string;
  jednostka: string;
  format: Wielkosc;
  /** Czy dodatnie wartości rysujemy w dół. Moment leży po stronie rozciąganej, ugięcie tam, gdzie ugina się belka. */
  wDol: boolean;
  /** Co znaczy plus. */
  umowa: string;
  granica: string;
}

export const WIELKOSCI: Record<WielkoscWykresu, OpisWielkosci> = {
  M: { symbol: 'M', nazwa: 'Moment zginający', jednostka: 'kNm', format: 'moment', wDol: true, umowa: 'Dodatni, gdy rozciąga dół belki.', granica: 'nośność' },
  V: { symbol: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN', format: 'sila', wDol: false, umowa: 'Dodatnia, gdy pcha lewą część belki w górę.', granica: 'nośność' },
  T: { symbol: 'T', nazwa: 'Moment skręcający', jednostka: 'kNm', format: 'moment', wDol: false, umowa: 'Znaki jak dla siły poprzecznej.', granica: 'nośność' },
  ugiecie: { symbol: 'w', nazwa: 'Ugięcie', jednostka: 'mm', format: 'ugiecie', wDol: true, umowa: 'Dodatnie w dół.', granica: 'granica' },
};

/** Te same słowa co w przełączniku stanu w nagłówku strony. */
export const NAZWA_SKUTKU: Record<IdStanu, string> = {
  teraz: 'jak położone',
  sgn: 'obliczeniowe',
  charakterystyczna: 'charakterystyczne',
  quasiStala: 'quasi-stałe',
};

export function daneWykresu(wielkosc: WielkoscWykresu, analiza: Analiza, stan: IdStanu): DaneWykresu {
  const { x, sgn, nosnosci, sgnPrzesunieta } = analiza;
  const { sily, ugiecie } = analiza.stany[stan];
  const obwiednia = stan === 'sgn' && wielkosc !== 'ugiecie';
  const wspolne = { wielkosc, x, obwiednia, przesunieta: null, zredukowany: null };
  switch (wielkosc) {
    case 'M':
      return {
        ...wspolne,
        min: obwiednia ? sgn.Mmin : sily.M,
        max: obwiednia ? sgn.Mmax : sily.M,
        przesunieta: obwiednia ? { min: sgnPrzesunieta.Mmin, max: sgnPrzesunieta.Mmax } : null,
        granicaPlus: nosnosci.MRdDol,
        granicaMinus: nosnosci.MRdGora,
      };
    case 'V':
      return {
        ...wspolne, min: obwiednia ? sgn.Vmin : sily.V, max: obwiednia ? sgn.Vmax : sily.V,
        granicaPlus: nosnosci.VRd, granicaMinus: nosnosci.VRd, zredukowany: obwiednia ? analiza.VEdMiarodajne : null,
      };
    case 'T':
      return {
        ...wspolne, min: obwiednia ? sgn.Tmin : sily.T, max: obwiednia ? sgn.Tmax : sily.T,
        granicaPlus: nosnosci.TRd, granicaMinus: nosnosci.TRd,
      };
    case 'ugiecie': {
      // Granica ugięcia dotyczy użytkowalności, więc przy obciążeniach obliczeniowych nie ma jej z czym porównać.
      const linia = stan === 'sgn' ? null : granicaUgiecia(analiza);
      return { ...wspolne, min: ugiecie, max: ugiecie, granicaPlus: linia, granicaMinus: linia };
    }
    default:
      return wielkosc satisfies never;
  }
}

/**
 * Ugięcie po latach, w każdym miejscu z tego układu obciążeń, który jest tam najgorszy. Zgadza się z warunkami w tabeli, a jeden układ
 * w belce ciągłej by się nie zgadzał. Bez znaku, bo sąsiednie przęsła ugina w przeciwne strony inny układ.
 */
export function daneNajwiekszegoUgiecia(analiza: Analiza): DaneWykresu {
  const zwykle = daneWykresu('ugiecie', analiza, 'quasiStala');
  const granica = zwykle.granicaPlus;
  if (!granica) return zwykle;
  const w = analiza.wytezenia.ugiecie.map((u, i) => u * granica[i]!);
  return { ...zwykle, min: w, max: w };
}

/** Granica ugięcia zależy od rozpiętości, więc każda część belki między podporami ma swoją. */
function granicaUgiecia({ x, reakcje, sprawdzenia }: Analiza): Tablica | null {
  const L = x[x.length - 1]!;
  const granice = [...new Set([0, ...reakcje.teraz.map((r) => r.x), L])].sort((a, b) => a - b);
  const czesci = granice.slice(0, -1).map((od, i) => ({
    od, do: granice[i + 1]!, granica: sprawdzenia.find((s) => s.id === `sgu-ugiecie-${i + 1}`)?.granica ?? Number.NaN,
  }));
  if (czesci.every((c) => Number.isNaN(c.granica))) return null;
  let k = 0;
  return Float64Array.from(x, (v, i) => {
    // W podwojonej stacji nad podporą pierwszy element należy do części po lewej, drugi do części po prawej.
    while (k < czesci.length - 1 && (v > czesci[k]!.do || (v === czesci[k]!.do && x[i - 1] === v))) k++;
    return czesci[k]!.granica;
  });
}

/** Poniżej 0,05 kNm wykres pokazywałby same zera. */
export const skrecanieWystepuje = (analiza: Analiza, stan: IdStanu): boolean =>
  [analiza.sgn.Tmin, analiza.sgn.Tmax, analiza.stany[stan].sily.T].some((t) => t.some((v) => Math.abs(v) >= 0.05));

export interface Ekstremum {
  i: number;
  x: number;
  wartosc: number;
}

/** Największa wartość po dodatniej (`znak` = 1) albo ujemnej stronie. null, gdy ta strona jest pusta. */
export function ekstremum(x: Tablica, y: Tablica, znak: 1 | -1): Ekstremum | null {
  let naj = -1;
  for (let i = 0; i < y.length; i++) {
    const v = y[i]! * znak;
    // Próg bierze pierwszy z równych szczytów, więc podpis nie przeskakuje przez błąd zaokrąglenia.
    if (v > 1e-6 && (naj < 0 || v > y[naj]! * znak * (1 + 1e-9))) naj = i;
  }
  return naj < 0 ? null : { i: naj, x: x[naj]!, wartosc: y[naj]! };
}

export function najwiekszyBezwzglednie(dane: DaneWykresu): number | null {
  const a = ekstremum(dane.x, dane.max, 1);
  const b = ekstremum(dane.x, dane.min, -1);
  if (!a || !b) return (a ?? b)?.x ?? null;
  return a.wartosc >= -b.wartosc ? a.x : b.x;
}

/** Wartość po lewej i po prawej stronie miejsca `x`. Różnią się tylko w miejscu skoku. */
export function wartosciW(xs: Tablica, ys: Tablica, x: number): { lewa: number; prawa: number } {
  const n = xs.length;
  let a = 0;
  let b = n;
  while (a < b) {
    const s = (a + b) >> 1;
    if (xs[s]! < x - 1e-9) a = s + 1;
    else b = s;
  }
  if (a >= n) return { lewa: ys[n - 1]!, prawa: ys[n - 1]! };
  if (Math.abs(xs[a]! - x) <= 1e-9) {
    let c = a;
    while (c + 1 < n && Math.abs(xs[c + 1]! - x) <= 1e-9) c++;
    return { lewa: ys[a]!, prawa: ys[c]! };
  }
  if (a === 0) return { lewa: ys[0]!, prawa: ys[0]! };
  const t = (x - xs[a - 1]!) / (xs[a]! - xs[a - 1]!);
  const v = ys[a - 1]! + t * (ys[a]! - ys[a - 1]!);
  return { lewa: v, prawa: v };
}

/** Co rysuje każdy wykres. Jedyne miejsce, które wie, z których tablic analizy bierze się M, V, T i ugięcie. */
import { NAZWA_SKUTKU } from '@strzemie/edycja/csv-belki';
import type { Analiza, IdStanu, Obwiednia, Tablica } from '@strzemie/silnik';
import type { Wielkosc } from '../format.ts';
import { maBok, maSilePodluzna, type Rzut } from '@strzemie/edycja/kierunki';
import type { WielkoscWykresu } from '../stan/widok.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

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
  /** Szczyty nad podporami pośrednimi sprzed zmniejszenia. Brak = nic nie ścięto. */
  nadPodporami?: NonNullable<Obwiednia['nadPodporami']>;
  /** Nazwy z drugiej płaszczyzny. Bez nich obowiązuje `WIELKOSCI`. */
  opis: OpisWielkosci;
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
  N: { symbol: 'N', nazwa: 'Siła podłużna', jednostka: 'kN', format: 'sila', wDol: false, umowa: 'Dodatnia, gdy rozciąga belkę.', granica: 'nośność' },
  T: { symbol: 'T', nazwa: 'Moment skręcający', jednostka: 'kNm', format: 'moment', wDol: false, umowa: 'Znaki jak dla siły poprzecznej.', granica: 'nośność' },
  ugiecie: { symbol: 'w', nazwa: 'Ugięcie', jednostka: 'mm', format: 'ugiecie', wDol: true, umowa: 'Dodatnie w dół.', granica: 'granica' },
};

/** W belce, która zgina się w dwóch płaszczyznach, moment pionowy sam nie rozstrzyga, więc granica dotyczy tylko obecnego kierunku. */
const PRZY_KIERUNKU = 'nośność przy tym kierunku';

/** Litery są z Eurokodu, takie same jak w Robocie i RFEM: M_y i V_z w pionie, M_z i V_y w bok. */
const W_DWOCH_PLASZCZYZNACH: Record<Rzut, Partial<Record<WielkoscWykresu, Partial<OpisWielkosci>>>> = {
  boku: { M: { symbol: 'M_y', granica: PRZY_KIERUNKU }, V: { symbol: 'V_z', granica: PRZY_KIERUNKU } },
  gory: {
    M: { symbol: 'M_z', umowa: 'Dodatni, gdy rozciąga przód belki.', granica: PRZY_KIERUNKU },
    V: { symbol: 'V_y', umowa: 'Znaki jak dla siły w pionie, widziane z góry.', granica: 'nośność na samą siłę w bok' },
    ugiecie: { symbol: 'w_y', nazwa: 'Ugięcie w bok', umowa: 'Dodatnie ku patrzącemu na belkę z boku.' },
  },
};

/** Te same słowa co w przełączniku stanu w nagłówku strony. */
export { NAZWA_SKUTKU };

/** Wykresy tej belki od góry. Siła podłużna i skręcanie są tylko wtedy, gdy występują, a z góry widać też samo ugięcie w bok. */
export function wielkosciWykresow(analiza: Analiza, stan: IdStanu, rzut: Rzut = 'boku'): WielkoscWykresu[] {
  const { sgn, stany } = analiza;
  const zgina = rzut === 'boku' || [sgn.bok?.Mmin, sgn.bok?.Mmax, sgn.bok?.Vmin, sgn.bok?.Vmax, stany[stan].sily.bok?.M].some((t) => t?.some((v) => Math.abs(v) >= 0.05));
  return [...(zgina ? ['M', 'V'] as const : []), ...(maSilePodluzna(analiza) ? ['N'] as const : []), ...(skrecanieWystepuje(analiza, stan) ? ['T'] as const : []), 'ugiecie'];
}

/** Dane w drugiej płaszczyźnie: te same zasady co w pionie, inne tablice. */
function daneWBok(wielkosc: 'M' | 'V' | 'ugiecie', analiza: Analiza, stan: IdStanu, opis: OpisWielkosci): DaneWykresu {
  const { x, sgn: { bok: sgn }, nosnosciBok: R } = analiza;
  const pola = analiza.stany[stan];
  const zera = new Float64Array(x.length);
  const obwiednia = stan === 'sgn' && wielkosc !== 'ugiecie';
  const wspolne = { wielkosc, x, obwiednia, przesunieta: null, zredukowany: null, opis };
  if (wielkosc === 'ugiecie') {
    const linia = stan === 'sgn' ? null : granicaUgiecia(analiza);
    const w = pola.bok?.ugiecie ?? zera;
    return { ...wspolne, min: w, max: w, granicaPlus: linia, granicaMinus: linia };
  }
  const teraz = pola.sily.bok?.[wielkosc] ?? zera;
  const [min, max] = obwiednia ? [sgn?.[`${wielkosc}min`] ?? zera, sgn?.[`${wielkosc}max`] ?? zera] : [teraz, teraz];
  // Ścinanie w bok ma własną nośność, a jak łączy się ze ścinaniem w pionie, mówi dopiero wytężenie.
  const granica = !R ? null : wielkosc === 'M' ? R.MRd : R.VRdc.map((c, i) => Math.max(c, Math.min(element(R.VRds, i), element(R.VRdmax, i))));
  return { ...wspolne, min, max, granicaPlus: granica, granicaMinus: granica };
}

export function daneWykresu(wielkosc: WielkoscWykresu, analiza: Analiza, stan: IdStanu, rzut: Rzut = 'boku'): DaneWykresu {
  const { x, sgn, nosnosci, sgnPrzesunieta } = analiza;
  const { sily, ugiecie } = analiza.stany[stan];
  const obwiednia = stan === 'sgn' && wielkosc !== 'ugiecie';
  // Nośność i użytkowalność ścinają szczyt nad podporą zespoloną tak samo, więc w każdym z tych stanów wykres podpisuje obie liczby.
  const { nadPodporami } = obwiednia ? sgn : analiza.stany[stan];
  const opis = maBok(analiza) ? { ...WIELKOSCI[wielkosc], ...W_DWOCH_PLASZCZYZNACH[rzut][wielkosc] } : WIELKOSCI[wielkosc];
  if (rzut === 'gory' && (wielkosc === 'M' || wielkosc === 'V' || wielkosc === 'ugiecie')) return daneWBok(wielkosc, analiza, stan, opis);
  const wspolne = { wielkosc, x, obwiednia, przesunieta: null, zredukowany: null, opis };
  switch (wielkosc) {
    case 'M':
      return {
        ...wspolne,
        min: obwiednia ? sgn.Mmin : sily.M,
        max: obwiednia ? sgn.Mmax : sily.M,
        przesunieta: obwiednia ? { min: sgnPrzesunieta.Mmin, max: sgnPrzesunieta.Mmax } : null,
        ...(nadPodporami && { nadPodporami }),
        granicaPlus: nosnosci.MRdDol,
        granicaMinus: nosnosci.MRdGora,
      };
    case 'V':
      return {
        ...wspolne, min: obwiednia ? sgn.Vmin : sily.V, max: obwiednia ? sgn.Vmax : sily.V,
        granicaPlus: nosnosci.VRd, granicaMinus: nosnosci.VRd, zredukowany: obwiednia ? analiza.VEdMiarodajne : null,
      };
    case 'N': {
      const zera = new Float64Array(x.length);
      const teraz = sily.N ?? zera;
      return { ...wspolne, min: obwiednia ? sgn.N?.min ?? zera : teraz, max: obwiednia ? sgn.N?.max ?? zera : teraz, granicaPlus: null, granicaMinus: null };
    }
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
  const w = analiza.wytezenia.ugiecie.map((u, i) => u * wymagane(granica[i], 'granica'));
  return { ...zwykle, min: w, max: w };
}

/** Granica ugięcia zależy od rozpiętości, więc każda część belki między podporami ma swoją. */
function granicaUgiecia({ x, reakcje, sprawdzenia }: Analiza): Tablica | null {
  const L = wymagane(x[x.length - 1], 'położenie');
  const granice = [...new Set([0, ...reakcje.teraz.map((r) => r.x), L])].sort((a, b) => a - b);
  const czesci = granice.slice(0, -1).map((od, i) => ({
    od, do: wymagane(granice[i + 1], 'granica'), granica: sprawdzenia.find((s) => s.id === `sgu-ugiecie-${i + 1}`)?.granica ?? Number.NaN,
  }));
  if (czesci.every((c) => Number.isNaN(c.granica))) return null;
  let k = 0;
  return Float64Array.from(x, (v, i) => {
    // W podwojonej stacji nad podporą pierwszy element należy do części po lewej, drugi do części po prawej.
    while (k < czesci.length - 1 && (v > wymagane(czesci[k], 'część').do || (v === wymagane(czesci[k], 'część').do && x[i - 1] === v))) k++;
    return wymagane(czesci[k], 'część').granica;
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
    const v = wymagane(y[i], 'rzędna') * znak;
    // Próg bierze pierwszy z równych szczytów, więc podpis nie przeskakuje przez błąd zaokrąglenia.
    if (v > 1e-6 && (naj < 0 || v > wymagane(y[naj], 'rzędna') * znak * (1 + 1e-9))) naj = i;
  }
  return naj < 0 ? null : { i: naj, x: wymagane(x[naj], 'położenie'), wartosc: wymagane(y[naj], 'rzędna') };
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
    if (element(xs, s) < x - 1e-9) a = s + 1;
    else b = s;
  }
  if (a >= n) return { lewa: element(ys, n - 1), prawa: element(ys, n - 1) };
  if (Math.abs(element(xs, a) - x) <= 1e-9) {
    let c = a;
    while (c + 1 < n && Math.abs(element(xs, c + 1) - x) <= 1e-9) c++;
    return { lewa: element(ys, a), prawa: element(ys, c) };
  }
  if (a === 0) return { lewa: element(ys, 0), prawa: element(ys, 0) };
  const t = (x - element(xs, a - 1)) / (element(xs, a) - element(xs, a - 1));
  const v = element(ys, a - 1) + t * (element(ys, a) - element(ys, a - 1));
  return { lewa: v, prawa: v };
}

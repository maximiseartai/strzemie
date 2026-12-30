/**
 * Nośność graniczna belki na zginanie, z przejściem momentów na podpory.
 *
 * W pożarze przęsło słabnie szybciej niż przekrój nad podporą, bo górne pręty są chłodne. Zanim belka ciągła runie, moment przechodzi
 * więc z przęsła na podpory (E.3). Belka stoi, dopóki da się dobrać momenty nad podporami tak, żeby cały wykres zmieścił się
 * między nośnością dołu i góry. Szukamy największego mnożnika obciążenia, przy którym to się jeszcze udaje.
 *
 * To programowanie liniowe z kilkoma niewiadomymi: mnożnik i momenty nad podporami. Rozwiązujemy je tak, jak myśli inżynier:
 * tam, gdzie wykres wystaje poza nośność, wstawiamy przegub, aż nic nie wystaje.
 */
import type { Tablica } from '../wyniki.ts';

export interface BelkaDoRozwiazania {
  /** Moment od obciążenia przy zerowych momentach nad podporami, kNm. W każdej stacji najmniejszy i największy. */
  Mmin: Tablica;
  Mmax: Tablica;
  /** Które momenty podporowe sięgają do stacji `i` i jaką częścią: pozycje od `naStacje·i`. Udział 0 = żaden. */
  podpora: Uint8Array;
  udzial: Tablica;
  /** Ile ich może sięgać do jednej stacji. Między zwykłymi podporami dwa, a w belce z przegubami albo łyżwami wszystkie. */
  naStacje: number;
  /** Liczba nieznanych momentów nad podporami. */
  niewiadome: number;
}

/** Przekrój, w którym nośność jest w całości wykorzystana. */
export interface PrzegubPozaru {
  stacja: number;
  strona: 'dol' | 'gora';
  /** Waga jego nośności w równaniu równowagi. */
  waga: number;
}

export interface NosnoscGraniczna {
  mnoznik: number;
  przeguby: PrzegubPozaru[];
  /** Numery wykorzystanych warunków. Podane przy następnej chwili pożaru skracają obliczenia. */
  baza: number[];
}

const BEZ_GRANIC = 1e7;

/** Rozwiązuje układ n równań metodą Gaussa. `m` ma wiersze z wyrazem wolnym na końcu i zostaje zniszczona. */
function gauss(m: Float64Array[]): Float64Array {
  const n = m.length;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i]![k]!) > Math.abs(m[p]![k]!)) p = i;
    [m[k], m[p]] = [m[p]!, m[k]!];
    const glowny = m[k]!;
    for (let i = 0; i < n; i++) {
      if (i === k || m[i]![k] === 0) continue;
      const c = m[i]![k]! / glowny[k]!;
      for (let j = k; j <= n; j++) m[i]![j]! -= c * glowny[j]!;
    }
  }
  return Float64Array.from(m, (wiersz, k) => wiersz[n]! / wiersz[k]!);
}

/**
 * @param dol nośność przy rozciąganiu dołu w każdej stacji, kNm
 * @param gora przy rozciąganiu góry, dodatnia
 */
export function nosnoscGraniczna({ Mmin, Mmax, podpora, udzial, naStacje, niewiadome }: BelkaDoRozwiazania, dol: Tablica, gora: Tablica, poprzednia?: readonly number[]): NosnoscGraniczna {
  const n = Mmax.length;
  const d = niewiadome + 1;
  let skala = 1e-9;
  for (let i = 0; i < n; i++) skala = Math.max(skala, Math.abs(Mmax[i]!), Math.abs(Mmin[i]!));
  const zero = 1e-9 * skala;
  // Warunki 0..n-1: dół w stacji, n..2n-1: góra, dalej granice niewiadomych, żeby zawsze było od czego zacząć.
  const wspolczynniki = (c: number): Float64Array => {
    const a = new Float64Array(d);
    if (c >= 2 * n) {
      const k = c - 2 * n;
      a[k < d ? k : k - niewiadome] = k < d ? 1 : -1;
      return a;
    }
    const znak = c < n ? 1 : -1;
    const i = c < n ? c : c - n;
    const M = znak * (c < n ? Mmax[i]! : Mmin[i]!);
    a[0] = Math.abs(M) < zero ? 0 : M;
    for (let w = naStacje * i; w < naStacje * (i + 1); w++) if (udzial[w] !== 0) a[podpora[w]! + 1]! += znak * udzial[w]!;
    return a;
  };
  const granica = (c: number): number => (c < n ? dol[c]! : c < 2 * n ? gora[c - n]! : BEZ_GRANIC);

  const baza = poprzednia ? [...poprzednia] : Array.from({ length: d }, (_, k) => 2 * n + k);
  const kolumny = baza.map(wspolczynniki);
  const jednostkowy = Float64Array.from({ length: d }, (_, k) => (k === 0 ? 1 : 0));
  /** Rozkłada wektor na kolumny bazy. */
  const rozloz = (cel: Float64Array) => gauss(Array.from(cel, (v, w) => Float64Array.from([...kolumny.map((k) => k[w]!), v])));
  let wagi = rozloz(jednostkowy);
  let y = new Float64Array(d);
  for (let krok = 0; krok < 500; krok++) {
    // Niewiadome, przy których wszystkie warunki z bazy są wykorzystane dokładnie.
    y = gauss(kolumny.map((a, k) => Float64Array.from([...a, granica(baza[k]!)]))) as Float64Array<ArrayBuffer>;
    let wchodzi = -1;
    let najgorzej = -zero;
    const lambda = y[0]!;
    for (let i = 0; i < n; i++) {
      let podporowy = 0;
      if (niewiadome > 0) for (let w = naStacje * i; w < naStacje * (i + 1); w++) podporowy += udzial[w]! * y[podpora[w]! + 1]!;
      const [max, min] = [Mmax[i]!, Mmin[i]!];
      const naDole = dol[i]! - (max < zero && max > -zero ? 0 : lambda * max) - podporowy;
      const naGorze = gora[i]! + (min < zero && min > -zero ? 0 : lambda * min) + podporowy;
      if (naDole < najgorzej) [najgorzej, wchodzi] = [naDole, i];
      if (naGorze < najgorzej) [najgorzej, wchodzi] = [naGorze, n + i];
      // Przy długim szukaniu bierzemy pierwszy przekroczony warunek, bo ta reguła nigdy się nie zapętla.
      if (krok > 100 && wchodzi >= 0) break;
    }
    if (wchodzi < 0) break;
    const a = wspolczynniki(wchodzi);
    const kierunek = rozloz(a);
    let wychodzi = -1;
    let iloraz = Infinity;
    for (let k = 0; k < d; k++) {
      if (kierunek[k]! <= 1e-10) continue;
      const q = Math.max(0, wagi[k]!) / kierunek[k]!;
      if (q < iloraz - 1e-12 || (q < iloraz + 1e-12 && (wychodzi < 0 || (krok > 100 ? baza[k]! < baza[wychodzi]! : kierunek[k]! > kierunek[wychodzi]!)))) [iloraz, wychodzi] = [q, k];
    }
    if (wychodzi < 0) break;
    baza[wychodzi] = wchodzi;
    kolumny[wychodzi] = a;
    wagi = rozloz(jednostkowy);
  }
  const mnoznik = y[0]! >= BEZ_GRANIC * 0.99 ? Infinity : Math.max(0, y[0]!);
  return {
    mnoznik, baza,
    przeguby: baza.flatMap((c, k) => (c < 2 * n && wagi[k]! > 1e-9 / skala ? [{ stacja: c % n, strona: c < n ? 'dol' : 'gora', waga: wagi[k]! } as const] : [])),
  };
}

/**
 * Przekrój żelbetowy zginany w dowolnym kierunku, z siłą podłużną: równowaga przy danym obciążeniu i stany graniczne.
 *
 * Przekrój zostaje płaski: ε(y, z) = e0 + ky·y + kz·z, gdzie y i z liczymy od środka ciężkości betonu, a rozciąganie jest dodatnie.
 * Moment w pionie M = -∫σ·y dA rozciąga dół, a moment w bok M_bok = ∫σ·z dA rozciąga stronę dodatniego z.
 *
 * Siły w betonie liczymy po krawędziach obrysu z twierdzenia Greena: gdy v biegnie wzdłuż gradientu odkształceń, a w w poprzek,
 * to ∫σ dA = ∮ w·σ(v) dv. Działa to dla każdego wielokąta, także z otworem, a krawędzie dzielimy tam, gdzie prawo betonu się załamuje,
 * więc przy wykresie parabolicznym wynik jest ścisły. N, mm, MPa.
 */
import { element, paryWKolo } from '../krotki.ts';
import type { PrawoStali } from '../sgu/rownowaga.ts';
import type { Geometria } from './geometria.ts';

/** Pręt w układzie środka ciężkości. */
export interface PretUkosny {
  y: number;
  z: number;
  As: number;
  /** Czy pręt wolno liczyć w ściskaniu, 9.2.1.2(3). */
  trzymany: boolean;
}

export interface PrzekrojUkosny {
  /** Po cztery liczby na krawędź: y i z początku, y i z końca. Beton leży po lewej, gdy z rośnie w prawo. */
  krawedzie: Float64Array;
  /** Wierzchołki obrysu, po dwie liczby: y i z. */
  wierzcholki: Float64Array;
  prety: readonly PretUkosny[];
  A: number;
  I: number;
  Ibok: number;
  D: number;
}

/** Sam beton. Pręty dokłada `zPretami`, bo zmieniają się wzdłuż belki. */
export function betonUkosny({ obrys, otwor, yc, zc, A, I, Ibok, D }: Geometria): Omit<PrzekrojUkosny, 'prety'> {
  const boki = (punkty: readonly { y: number; z: number }[]): number[] => {
    const wspolrzedne: number[] = [];

    for (const [p, q] of paryWKolo(punkty)) wspolrzedne.push(p.y - yc, p.z - zc, q.y - yc, q.z - zc);

    return wspolrzedne;
  };

  return {
    krawedzie: Float64Array.from([...boki(obrys), ...(otwor ? boki([...otwor].reverse()) : [])]),
    wierzcholki: Float64Array.from(obrys.flatMap((p) => [p.y - yc, p.z - zc])),
    A, I, Ibok, D,
  };
}

/** Płaszczyzna odkształceń względem środka ciężkości betonu. Krzywizna w pionie to -ky, a w bok kz, 1/mm. */
export interface Odksztalcenia {
  e0: number;
  ky: number;
  kz: number;
}

/** Obciążenie przekroju, N i Nmm. */
export interface Obciazenie {
  N: number;
  M: number;
  Mbok: number;
}

/**
 * Prawo betonu ściskanego podane liczbami, a nie funkcją, bo całkujemy je dziesiątki tysięcy razy na jedną analizę:
 * liniowe, paraboliczno-prostokątne (3.17) albo nieliniowe (3.14). Muszą dawać to samo, co prawa w `sgu/rownowaga.ts`.
 */
export type PrawoDoCalek =
  | { rodzaj: 'liniowe'; E: number }
  | { rodzaj: 'parabola'; fcd: number; epsC2: number; n: number }
  | { rodzaj: 'nieliniowe'; fcm: number; Ecm: number; epsC1: number; epsCu1: number };

const G3 = Float64Array.of(0.5 - Math.sqrt(0.15), 5 / 18, 0.5, 8 / 18, 0.5 + Math.sqrt(0.15), 5 / 18);
const G5 = Float64Array.of(
  0.04691007703066802, 0.11846344252809454, 0.23076534494715845, 0.23931433524968324, 0.5, 0.28444444444444444,
  0.7692346550528415, 0.23931433524968324, 0.953089922969332, 0.11846344252809454,
);

const MAKS_ITERACJI = 40;
const TOLERANCJA = 1e-8;

export interface Rozwiazanie extends Odksztalcenia {
  /**
   * Sztywność w tym stanie: [N/e0, N/ky, N/kz, Sy/ky, Sy/kz, Sz/kz], gdzie Sy = ∫σ·y i Sz = ∫σ·z.
   * Przy prawach liniowych opisuje cały przekrój przez rysę.
   */
  sztywnosc: Float64Array;
}

/**
 * Oddaje funkcję, która szuka równowagi przekroju przez rysę. Jej wynik null znaczy, że przekrój nie przeniesie takiego obciążenia.
 * Drugi argument to stan, od którego zaczynamy, np. z sąsiedniej stacji.
 * @param trzymana strop nie pozwala belce wygiąć się w bok: kz = 0, a moment w bok jest taki, jaki wyjdzie
 */
export function szukajRownowagi(
  p: PrzekrojUkosny, beton: PrawoDoCalek, stal: PrawoStali, trzymana: boolean,
): (o: Obciazenie, start: Odksztalcenia) => Rozwiazanie | null {
  if (p.prety.length === 0) return () => null;
  const b = p.krawedzie;
  const ile = p.prety.length;
  const prety = Float64Array.from(p.prety.flatMap((q) => [q.y, q.z, q.As]));
  const wezly = beton.rodzaj === 'liniowe' || (beton.rodzaj === 'parabola' && beton.n === 2) ? G3 : G5;
  const rodzaj = beton.rodzaj === 'liniowe' ? 0 : beton.rodzaj === 'parabola' ? 1 : 2;
  /** Skrócenie, przy którym zmienia się wzór. */
  const zalamanie = beton.rodzaj === 'parabola' ? beton.epsC2 : beton.rodzaj === 'nieliniowe' ? beton.epsCu1 : Infinity;
  const E0 = beton.rodzaj === 'liniowe' ? beton.E : 0;
  const [fcd, epsC2, n] = beton.rodzaj === 'parabola' ? [beton.fcd, beton.epsC2, beton.n] : [0, 1, 2];
  const [fcm, epsC1, kc] = beton.rodzaj === 'nieliniowe' ? [beton.fcm, beton.epsC1, (1.05 * beton.Ecm * beton.epsC1) / beton.fcm] : [0, 1, 2];
  const koncowe = (() => { const eta = zalamanie / epsC1; return rodzaj === 2 ? (fcm * (kc * eta - eta * eta)) / (1 + (kc - 2) * eta) : 0; })();
  const wymiar = Math.sqrt(p.I / p.A);

  // Naprężenie i styczna w ostatnio policzonym punkcie prawa betonu.
  let sB = 0;
  let eB = 0;
  const prawo = (e: number): void => {
    if (rodzaj === 0) {
      sB = E0 * e;
      eB = E0;
    } else if (e >= zalamanie) {
      sB = rodzaj === 1 ? fcd : koncowe;
      eB = 0;
    } else if (rodzaj === 1) {
      const u = 1 - e / epsC2;
      if (n === 2) {
        sB = fcd * (1 - u * u);
        eB = (2 * fcd * u) / epsC2;
      } else {
        const v = u ** (n - 1);
        sB = fcd * (1 - v * u);
        eB = ((fcd * n) / epsC2) * v;
      }
    } else {
      const eta = e / epsC1;
      const m = 1 + (kc - 2) * eta;
      sB = (fcm * eta * (kc - eta)) / m;
      eB = ((fcm / epsC1) * (kc - 2 * eta - (kc - 2) * eta * eta)) / (m * m);
    }
  };

  // Siły i sztywność w ostatnio policzonym stanie.
  let [F, Sy, Sz, j00, j01, j02, j11, j12, j22] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const policz = (e0: number, ky: number, kz: number): void => {
    F = Sy = Sz = j00 = j01 = j02 = j11 = j12 = j22 = 0;
    const k = Math.sqrt(ky * ky + kz * kz);
    if (k === 0) {
      if (e0 < 0) {
        prawo(-e0);
        F = -sB * p.A;
        j00 = eB * p.A;
        j11 = eB * p.I;
        j12 = eB * p.D;
        j22 = eB * p.Ibok;
      }
    } else {
      const cy = ky / k;
      const cz = kz / k;
      let Fb = 0, Fv = 0, Fw = 0, A = 0, Bv = 0, Bw = 0, Cvv = 0, Cvw = 0, Cww = 0;
      for (let i = 0; i < b.length; i += 4) {
        const y0 = b[i]!, z0 = b[i + 1]!, y1 = b[i + 2]!, z1 = b[i + 3]!;
        const v0 = cy * y0 + cz * z0;
        const dv = cy * y1 + cz * z1 - v0;
        if (dv < 1e-9 && dv > -1e-9) continue;
        const w0 = cy * z0 - cz * y0;
        const dw = cy * z1 - cz * y1 - w0;
        // Skrócenie wzdłuż krawędzi: s0 + ds·t. Interesuje nas tylko część ściskana.
        const s0 = -e0 - k * v0;
        const ds = -k * dv;
        const zero = -s0 / ds;
        let od = ds > 0 && zero > 0 ? zero : 0;
        const dokad = ds > 0 || zero > 1 ? 1 : zero;
        const zal = (zalamanie - s0) / ds;
        while (od < dokad) {
          const koniec = zal > od + 1e-12 && zal < dokad ? zal : dokad;
          const dl = koniec - od;
          for (let g = 0; g < wezly.length; g += 2) {
            const t = od + dl * wezly[g]!;
            const v = v0 + dv * t;
            const ww = w0 + dw * t;
            const waga = wezly[g + 1]! * dl * dv * ww;
            prawo(s0 + ds * t);
            const q = -sB * waga;
            const E = eB * waga;
            Fb += q;
            Fv += q * v;
            Fw += q * ww;
            A += E;
            Bv += E * v;
            Bw += E * ww;
            Cvv += E * v * v;
            Cvw += E * ww * v;
            Cww += E * ww * ww;
          }
          od = koniec;
        }
      }
      Fw /= 2;
      Bw /= 2;
      Cvw /= 2;
      Cww /= 3;
      // y = cy·v - cz·w,  z = cz·v + cy·w
      F = Fb;
      Sy = cy * Fv - cz * Fw;
      Sz = cz * Fv + cy * Fw;
      j00 = A;
      j01 = cy * Bv - cz * Bw;
      j02 = cz * Bv + cy * Bw;
      j11 = cy * cy * Cvv - 2 * cy * cz * Cvw + cz * cz * Cww;
      j12 = cy * cz * (Cvv - Cww) + (cy * cy - cz * cz) * Cvw;
      j22 = cz * cz * Cvv + 2 * cy * cz * Cvw + cy * cy * Cww;
    }
    for (let i = 0; i < 3 * ile; i += 3) {
      const y = prety[i]!, z = prety[i + 1]!, As = prety[i + 2]!;
      const eps = e0 + ky * y + kz * z;
      let sigma = stal.s(eps);
      let E = stal.ds(eps);
      if (eps < 0) {
        // Pręt zajmuje miejsce betonu, który już policzyliśmy.
        prawo(-eps);
        sigma += sB;
        E -= eB;
      }
      const f = sigma * As;
      const g = E * As;
      F += f;
      Sy += f * y;
      Sz += f * z;
      j00 += g;
      j01 += g * y;
      j02 += g * z;
      j11 += g * y * y;
      j12 += g * y * z;
      j22 += g * z * z;
    }
  };

  return (o, start) => {
    let { e0, ky, kz } = start;
    if (trzymana) kz = 0;
    const skala = Math.abs(o.N) + (Math.abs(o.M) + (trzymana ? 0 : Math.abs(o.Mbok))) / wymiar + 1;
    const reszta = () => Math.abs(F - o.N) + (Math.abs(Sy + o.M) + (trzymana ? 0 : Math.abs(Sz - o.Mbok))) / wymiar;
    policz(e0, ky, kz);
    let blad = reszta();
    for (let i = 0; i < MAKS_ITERACJI && blad > TOLERANCJA * skala; i++) {
      const r0 = o.N - F, r1 = -o.M - Sy, r2 = o.Mbok - Sz;
      let d0 = 0, d1 = 0, d2 = 0;
      if (trzymana) {
        const wyzn = j00 * j11 - j01 * j01;
        if (!(wyzn > 0)) return null;
        d0 = (r0 * j11 - r1 * j01) / wyzn;
        d1 = (r1 * j00 - r0 * j01) / wyzn;
      } else {
        const m00 = j11 * j22 - j12 * j12;
        const m01 = j02 * j12 - j01 * j22;
        const m02 = j01 * j12 - j02 * j11;
        const m11 = j00 * j22 - j02 * j02;
        const m12 = j01 * j02 - j00 * j12;
        const m22 = j00 * j11 - j01 * j01;
        const wyzn = j00 * m00 + j01 * m01 + j02 * m02;
        if (!(Math.abs(wyzn) > 1e-14 * Math.abs(j00 * j11 * j22))) return null;
        d0 = (r0 * m00 + r1 * m01 + r2 * m02) / wyzn;
        d1 = (r0 * m01 + r1 * m11 + r2 * m12) / wyzn;
        d2 = (r0 * m02 + r1 * m12 + r2 * m22) / wyzn;
      }
      // Pełny krok zwykle wystarcza. Gdy oddala od równowagi, skracamy go.
      let krok = 1;
      let nowy = Infinity;
      for (let j = 0; j < 12; j++) {
        policz(e0 + krok * d0, ky + krok * d1, kz + krok * d2);
        nowy = reszta();
        if (nowy < blad || nowy <= TOLERANCJA * skala) break;
        krok /= 2;
      }
      if (!(nowy < blad)) return null;
      e0 += krok * d0;
      ky += krok * d1;
      kz += krok * d2;
      blad = nowy;
    }
    return blad <= 1e-6 * skala ? { e0, ky, kz, sztywnosc: Float64Array.of(j00, j01, j02, j11, j12, j22) } : null;
  };
}

/** Odwrotność macierzy sztywności, ułożona tak samo. Z niej odkształcenia od dowolnych sił wychodzą jednym mnożeniem. */
export function podatnosc(s: Float64Array, trzymana: boolean): Float64Array {
  const [j00, j01, j02, j11, j12, j22] = [element(s, 0), element(s, 1), element(s, 2), element(s, 3), element(s, 4), element(s, 5)];

  if (trzymana) {
    const wyzn = j00 * j11 - j01 * j01;
    return Float64Array.of(j11 / wyzn, -j01 / wyzn, 0, j00 / wyzn, 0, 0);
  }
  const [m00, m01, m02] = [j11 * j22 - j12 * j12, j02 * j12 - j01 * j22, j01 * j12 - j02 * j11];
  const wyzn = j00 * m00 + j01 * m01 + j02 * m02;
  return Float64Array.of(m00 / wyzn, m01 / wyzn, m02 / wyzn, (j00 * j22 - j02 * j02) / wyzn, (j01 * j02 - j00 * j12) / wyzn, (j00 * j11 - j01 * j01) / wyzn);
}

/** @param f wynik `podatnosc`  @param Sy ∫σ·y, czyli -M, i `Sz` = ∫σ·z, czyli M_bok */
export const odSil = (f: Float64Array, N: number, Sy: number, Sz: number): Odksztalcenia => ({
  e0: f[0]! * N + f[1]! * Sy + f[2]! * Sz, ky: f[1]! * N + f[3]! * Sy + f[4]! * Sz, kz: f[2]! * N + f[4]! * Sy + f[5]! * Sz,
});

// --- Stany graniczne, 6.1 ---

/** Wykres paraboliczno-prostokątny betonu i stal z poziomą gałęzią, wartości obliczeniowe. */
export interface MaterialyGraniczne {
  fcd: number;
  epsC2: number;
  epsCu2: number;
  n: number;
  fyd: number;
  fydSciskania?: number;
  Es: number;
}

/** Punkt krzywej nośności, N i Nmm. */
export interface PunktGraniczny extends Obciazenie {
  /** Kierunek krzywizny, radiany od zginania w pionie. Oś obojętna jest do niego prostopadła. */
  kat: number;
  /** Położenie stanu: 0 do 1 to wysokość strefy ściskanej względem wysokości przekroju, 1 do 2 to przekrój w całości ściskany. */
  t: number;
}

interface Kierunek {
  cos: number;
  sin: number;
  /** Najbardziej ściskany wierzchołek i wysokość przekroju w tym kierunku. */
  vMin: number;
  H: number;
}

/** Oś v biegnie ku stronie rozciąganej. */
function kierunekKrzywizny({ wierzcholki: q }: PrzekrojUkosny, kat: number): Kierunek {
  // Dokładne zero dla kierunków głównych, żeby pręty leżące na jednej wysokości naprawdę na niej leżały.
  const czyste = (v: number) => (Math.abs(v) < 1e-15 ? 0 : v);
  const [cos, sin] = [czyste(Math.cos(kat)), czyste(Math.sin(kat))];
  let vMin = Infinity;
  let vMax = -Infinity;
  for (let i = 0; i < q.length; i += 2) {
    const v = sin * q[i + 1]! - cos * q[i]!;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  return { cos, sin, vMin, H: vMax - vMin };
}

/**
 * Odkształcenia graniczne: do t = 1 beton na ε_cu2 na krawędzi, a dalej obrót wokół punktu o skróceniu ε_c2, rys. 6.1.
 * Oddaje skrócenie najbardziej ściskanego wierzchołka i krzywiznę.
 */
const odksztalceniaGraniczne = ({ epsC2, epsCu2 }: MaterialyGraniczne, H: number, t: number): [number, number] => {
  if (t <= 1) return [epsCu2, epsCu2 / (t * H)];
  const k = ((2 - t) * epsCu2) / H;
  return [epsC2 + k * (1 - epsC2 / epsCu2) * H, k];
};

const doPotegi = (u: number, n: number): number => (n === 2 ? u * u : u ** n);

/** Siły w stanie granicznym: [N, M, M_bok] względem środka ciężkości. */
function silyGraniczne(p: PrzekrojUkosny, m: MaterialyGraniczne, { cos, sin, vMin, H }: Kierunek, t: number, wynik: Float64Array): void {
  const [skrot, k] = odksztalceniaGraniczne(m, H, t);
  const { fcd, epsC2, n, fyd, fydSciskania = fyd, Es } = m;
  const e0 = -skrot - k * vMin;
  const [cy, cz] = [-cos, sin];
  let F = 0, Fv = 0, Fw = 0;
  if (k * H < 1e-15) {
    F = -fcd * p.A;
  } else {
    const wezly = n === 2 ? G3 : G5;
    const { krawedzie: b } = p;
    for (let i = 0; i < b.length; i += 4) {
      const v0 = cy * b[i]! + cz * b[i + 1]!;
      const dv = cy * b[i + 2]! + cz * b[i + 3]! - v0;
      if (Math.abs(dv) < 1e-9) continue;
      const w0 = cy * b[i + 1]! - cz * b[i]!;
      const dw = cy * b[i + 3]! - cz * b[i + 2]! - w0;
      const s0 = -e0 - k * v0;
      const ds = -k * dv;
      // Od tego miejsca krawędzi beton jest ściskany, a od tego ma już pełną wytrzymałość.
      const [zero, pelna] = [-s0 / ds, (epsC2 - s0) / ds];
      const [od, dokad] = ds > 0 ? [Math.max(0, zero), Math.min(1, pelna)] : [Math.max(0, pelna), Math.min(1, zero)];
      if (dokad > od) {
        const dl = dokad - od;
        for (let g = 0; g < wezly.length; g += 2) {
          const t1 = od + dl * wezly[g]!;
          const u = 1 - (s0 + ds * t1) / epsC2;
          const v = v0 + dv * t1;
          const ww = w0 + dw * t1;
          const q = -fcd * (1 - (n === 2 ? u * u : Math.max(0, u) ** n)) * wezly[g + 1]! * dl * dv * ww;
          F += q;
          Fv += q * v;
          Fw += (q * ww) / 2;
        }
      }
      // Część prostokątna: w i v są liniowe, więc wystarczą wzory na wielomian.
      const [a, c] = ds > 0 ? [Math.max(0, pelna), 1] : [0, Math.min(1, pelna)];
      if (c > a) {
        const [va, vc, wa, wc] = [v0 + dv * a, v0 + dv * c, w0 + dw * a, w0 + dw * c];
        const q = -fcd * dv * (c - a);
        F += (q * (wa + wc)) / 2;
        Fv += (q * (2 * va * wa + va * wc + vc * wa + 2 * vc * wc)) / 6;
        Fw += (q * (wa * wa + wa * wc + wc * wc)) / 6;
      }
    }
  }
  let Sy = cy * Fv - cz * Fw;
  let Sz = cz * Fv + cy * Fw;

  for (const { y, z, As, trzymany } of p.prety) {
    const eps = e0 + k * (cy * y + cz * z);

    if (eps < 0 && !trzymany) continue;

    const f = As * (eps >= 0 ? Math.min(Es * eps, fyd) : fcd * (1 - doPotegi(Math.max(0, 1 + eps / epsC2), n)) - Math.min(-Es * eps, fydSciskania));

    F += f;
    Sy += f * y;
    Sz += f * z;
  }

  wynik[0] = F;
  wynik[1] = -Sy;
  wynik[2] = Sz;
}

/** Największe rozciąganie i największe ściskanie, które przekrój przenosi bez dodatkowego zginania, razem z momentami, przy których się to dzieje. */
export function graniceOsiowe(p: PrzekrojUkosny, m: MaterialyGraniczne): { rozciaganie: Obciazenie; sciskanie: Obciazenie } {
  const rozciaganie = { N: 0, M: 0, Mbok: 0 };
  for (const { y, z, As } of p.prety) {
    const f = As * m.fyd;
    rozciaganie.N += f;
    rozciaganie.M -= f * y;
    rozciaganie.Mbok += f * z;
  }
  const w = new Float64Array(3);
  silyGraniczne(p, m, kierunekKrzywizny(p, 0), 2, w);
  return { rozciaganie, sciskanie: { N: w[0]!, M: w[1]!, Mbok: w[2]! } };
}

/**
 * Stan graniczny przy danej sile i kierunku krzywizny. Rozciąganie maleje, gdy rośnie strefa ściskana, więc rozwiązanie jest jedno.
 * @param N musi leżeć między granicami z `graniceOsiowe`
 * @param start `t` z sąsiedniego kierunku
 */
export function punktGraniczny(p: PrzekrojUkosny, m: MaterialyGraniczne, N: number, kat: number, start = 0.3): PunktGraniczny {
  const kierunek = kierunekKrzywizny(p, kat);
  const w = new Float64Array(3);
  let skala = Math.abs(N);
  let Fmax = 0;
  for (const { As } of p.prety) Fmax += As * m.fyd;
  skala += Fmax;
  const f = (t: number) => {
    silyGraniczne(p, m, kierunek, t, w);
    return w[0]! - N;
  };
  // Na lewym końcu wszystkie pręty płyną, na prawym cały beton jest ściskany.
  let [a, fa, b, fb] = [0, Fmax - N, 2, -Infinity];
  let t = Math.min(Math.max(start, 1e-3), 1.99);
  let strona = 0;
  for (let i = 0; i < 100; i++) {
    const ft = f(t);
    if (Math.abs(ft) <= 1e-10 * skala || b - a < 1e-14) break;
    if (ft > 0) {
      [a, fa] = [t, ft];
      if (strona === 1) fb /= 2;
      strona = 1;
    } else {
      [b, fb] = [t, ft];
      if (strona === -1) fa /= 2;
      strona = -1;
    }
    const sieczna = fb === -Infinity ? Math.min(2 * t + 0.02, (t + 2) / 2) : (a * fb - b * fa) / (fb - fa);
    t = sieczna > a && sieczna < b ? sieczna : (a + b) / 2;
  }
  return { N, M: w[1]!, Mbok: w[2]!, kat, t };
}

/** Stan graniczny wprost z położenia odkształceń, bez szukania siły. @param t od 0, bez zera, do 2, jak w `PunktGraniczny` */
export function stanGraniczny(p: PrzekrojUkosny, m: MaterialyGraniczne, kat: number, t: number): PunktGraniczny {
  const w = new Float64Array(3);
  silyGraniczne(p, m, kierunekKrzywizny(p, kat), t, w);
  return { N: w[0]!, M: w[1]!, Mbok: w[2]!, kat, t };
}

/** Wszystko, co opisuje jeden stan graniczny, do notki i do rysunku przekroju. */
export interface OpisStanuGranicznego {
  /** Wysokość strefy ściskanej prostopadle do osi obojętnej, mm. Nieskończona, gdy cały przekrój jest ściskany. */
  x: number;
  /** Odległość najbardziej rozciąganego pręta od najbardziej ściskanego wierzchołka, mm. */
  d1: number;
  /** Odkształcenie tego pręta, bezwymiarowe, i najbardziej ściskanego betonu, ujemne. */
  epsStali: number;
  epsBetonu: number;
  /** Suma sił w prętach rozciąganych i we wszystkim, co jest ściskane, N. */
  Fs: number;
  Fc: number;
  AsRozciagane_mm2: number;
  /** Ramię sił w kierunku krzywizny, mm. */
  z: number;
  /** Gdzie działają obie siły, względem środka ciężkości betonu. */
  rozciaganie: { y: number; z: number };
  sciskanie: { y: number; z: number };
  odksztalcenia: Odksztalcenia;
}

export function srodekNaciskuBetonu(p: PrzekrojUkosny, m: MaterialyGraniczne, { kat, t }: Pick<PunktGraniczny, 'kat' | 't'>): OpisStanuGranicznego['sciskanie'] | null {
  const samBeton = new Float64Array(3);

  silyGraniczne({ ...p, prety: [] }, m, kierunekKrzywizny(p, kat), t, samBeton);

  const [sila = 0, moment = 0, momentBok = 0] = samBeton;

  return sila < 0 ? { y: -moment / sila, z: momentBok / sila } : null;
}

export function opiszStanGraniczny(p: PrzekrojUkosny, m: MaterialyGraniczne, { kat, t }: PunktGraniczny): OpisStanuGranicznego {
  const kierunek = kierunekKrzywizny(p, kat);
  const { cos, sin, vMin, H } = kierunek;
  const [skrot, k] = odksztalceniaGraniczne(m, H, t);
  const w = new Float64Array(3);
  silyGraniczne(p, m, kierunek, t, w);
  const v = (q: { y: number; z: number }) => sin * q.z - cos * q.y;
  let [d1, Fs, Sy, Sz, AsRozciagane_mm2] = [0, 0, 0, 0, 0];
  for (const q of p.prety) {
    const odSciskanego = v(q) - vMin;
    d1 = Math.max(d1, odSciskanego);
    const eps = k * odSciskanego - skrot;
    if (eps > 0) {
      const F = q.As * Math.min(m.Es * eps, m.fyd);
      Fs += F;
      AsRozciagane_mm2 += q.As;
      Sy += F * q.y;
      Sz += F * q.z;
    }
  }
  const Fc = Fs - w[0]!;
  // M = -ΣF·y i M_bok = ΣF·z, a ściskanie ma przeciwny znak niż rozciąganie.
  const sciskanie = Fc > 0 ? { y: (Sy + w[1]!) / Fc, z: (Sz - w[2]!) / Fc } : { y: 0, z: 0 };
  const rozciaganie = Fs > 0 ? { y: Sy / Fs, z: Sz / Fs } : { y: 0, z: 0 };

  return {
    x: k > 0 ? skrot / k : Infinity, d1, epsStali: k * d1 - skrot, epsBetonu: -skrot, Fs, Fc, AsRozciagane_mm2,
    // Gdy nic nie jest rozciągane, ramię mierzymy do pręta, który pierwszy zacząłby się rozciągać.
    z: (Fs > 0 ? v(rozciaganie) : vMin + d1) - v(sciskanie), rozciaganie, sciskanie,
    odksztalcenia: { e0: -skrot - k * vMin, ky: -k * cos, kz: k * sin },
  };
}

const TEN_SAM_KIERUNEK = 1e-12;

/**
 * Stan graniczny, w którym moment ma ten sam kierunek co zadany, przy stałej sile podłużnej. Kąt osi obojętnej szukamy w pełnym kole:
 * przy niesymetrycznych prętach oś potrafi przejść za pion. null = przy tej sile żaden moment w tym kierunku się nie mieści.
 */
export function stanWKierunku(p: PrzekrojUkosny, m: MaterialyGraniczne, { N, M, Mbok }: Obciazenie): PunktGraniczny | null {
  const { rozciaganie, sciskanie } = graniceOsiowe(p, m);
  if (!(N < rozciaganie.N && N > sciskanie.N)) return null;
  const cel = Math.atan2(Mbok, M);
  /** O ile punkt krzywej wyprzedza szukany kierunek, od -π do π. */
  const roznica = (q: PunktGraniczny) => {
    const r = Math.atan2(q.Mbok, q.M) - cel;
    return Math.atan2(Math.sin(r), Math.cos(r));
  };
  const KROK = Math.PI / 18;
  let a = punktGraniczny(p, m, N, cel);
  let ra = roznica(a);

  if (Math.abs(ra) < TEN_SAM_KIERUNEK) return a;

  const zwrot = ra > 0 ? -1 : 1;
  for (let i = 1; i <= 36; i++) {
    let b = punktGraniczny(p, m, N, a.kat + zwrot * KROK, a.t);
    let rb = roznica(b);
    if (ra * rb <= 0 && Math.abs(rb - ra) < Math.PI) {
      // Sieczne z połowieniem wagi, tak jak przy szukaniu osi obojętnej.
      let strona = 0;
      for (let j = 0; j < 60 && Math.abs(b.kat - a.kat) > 1e-13 && rb !== ra; j++) {
        const s = punktGraniczny(p, m, N, a.kat + ((b.kat - a.kat) * ra) / (ra - rb), a.t);
        const rs = roznica(s);
        if (Math.abs(rs) < TEN_SAM_KIERUNEK) return s;
        if (rs * ra > 0) {
          [a, ra] = [s, rs];
          if (strona === 1) rb /= 2;
          strona = 1;
        } else {
          [b, rb] = [s, rs];
          if (strona === -1) ra /= 2;
          strona = -1;
        }
      }
      return a;
    }
    [a, ra] = [b, rb];
  }
  return null;
}

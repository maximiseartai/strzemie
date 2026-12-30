/**
 * Jeden pręt: jego macierz sztywności, przeguby na końcach i pole sił i ugięć między nimi.
 *
 * Ruchy końców mają kolejność `RUCHY_PRETA`, najpierw początek, potem koniec, prawoskrętnie w osiach pręta. Siły i ugięcia w środku mają
 * znaki belki: V i M jak w `wyniki.ts` silnika, w dodatnie w dół przekroju, w_bok dodatnie w stronę z.
 * Równania: N' = -n, V' = -q, M' = V + m, ψ' = -κ, w' = ψ + V/GA_v, gdzie ψ to obrót przekroju, a κ jego krzywizna od momentów i ogrzania.
 */
import type { CechyPreta } from '../cechy.ts';

/** Wielkości, które w każdym przedziale pręta są wielomianem. Kolejność jest taka jak w tablicy wyników. */
export const WIELKOSCI = ['N', 'V', 'M', 'T', 'Vbok', 'Mbok', 'u', 'w', 'wbok', 'fi'] as const;
export type Wielkosc = (typeof WIELKOSCI)[number];
/** Współczynniki przy potęgach od 0 do 5. Ugięcie pod obciążeniem trapezowym ma stopień 5. */
export const WSPOLCZYNNIKI = 6;
/** Tyle liczb opisuje jeden przedział. */
export const NA_PRZEDZIAL = WIELKOSCI.length * WSPOLCZYNNIKI;
/** Składowe obciążenia pręta: wzdłuż, w dół, w bok, skręcająca, moment zginający w bok i w pionie. */
export const SKLADOWE = 6;

/** Krzywizny od momentów: κ = c11·M + c12·M_bok, κ_bok = c12·M + c22·M_bok, i odkształcenia od sił poprzecznych. Zero = tak się nie odkształca. */
export interface Podatnosc {
  c11: number;
  c12: number;
  c22: number;
  s: number;
  sBok: number;
}

/** Które z czterech niezależnych zachowań pręt w ogóle ma. W płaskiej ramie nie ma zginania w bok ani skręcania. */
export interface Dziala {
  wzdluz: boolean;
  pion: boolean;
  bok: boolean;
  skret: boolean;
}

export function podatnosc({ E, G, I, Ibok, D, Av, AvBok }: CechyPreta, { pion, bok }: Dziala): Podatnosc {
  const [s, sBok] = [pion ? 1 / (G * Av) : 0, bok ? 1 / (G * AvBok) : 0];
  // Pręt prowadzony w jednej płaszczyźnie nie wygina się w drugiej, więc przekrój bez osi symetrii zachowuje się jak zwykły.
  if (D === 0 || !pion || !bok) return { c11: 1 / (E * I), c12: 0, c22: 1 / (E * Ibok), s, sBok };
  const W = E * (I * Ibok - D * D);
  return { c11: Ibok / W, c12: D / W, c22: I / W, s, sBok };
}

// --- Macierz ---

const R = 12;

/**
 * Odwrotność podatności końca pręta, w miejscu. Zaczynamy od obrotów: ich część macierzy jest zawsze ujemna, a to, co po nich zostaje,
 * zawsze dodatnie. Od przesunięć zaczynać nie wolno, bo przy podatności na ścinanie ich wyraz może być zerem.
 */
function odwroc(a: Float64Array): void {
  const n = 4;
  for (const k of [2, 3, 0, 1]) {
    const p = 1 / a[k * n + k]!;
    a[k * n + k] = 1;
    for (let j = 0; j < n; j++) a[k * n + j]! *= p;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const q = a[i * n + k]!;
      a[i * n + k] = 0;
      if (q !== 0) for (let j = 0; j < n; j++) a[i * n + j]! -= q * a[k * n + j]!;
    }
  }
}

/** Ruch końca względem początku od sił (V, V_bok, M, M_bok) na początku: kolumny to siły, wiersze to w, w_bok, ψ, ψ_bok na końcu. */
function podatnoscKonca({ c11, c12, c22, s, sBok }: Podatnosc, L: number): Float64Array {
  const [a, b, c] = [-(L ** 3) / 6, -(L ** 2) / 2, -L];
  return Float64Array.of(
    a * c11 + s * L, a * c12, b * c11, b * c12,
    a * c12, a * c22 + sBok * L, b * c12, b * c22,
    b * c11, b * c12, c * c11, c * c12,
    b * c12, b * c22, c * c12, c * c22,
  );
}

const wiersze = (L: number): (readonly (readonly [number, number])[])[] => [
  // Ruch końca ponad sztywny ruch pręta, złożony z ruchów obu końców.
  [[7, -1], [1, 1], [5, L]], [[8, 1], [2, -1], [4, L]], [[11, -1], [5, 1]], [[10, -1], [4, 1]],
];
const kolumny = (L: number): (readonly (readonly [number, number])[])[] => [
  // Siły na końcach pręta od każdej z sił na jego początku.
  [[1, 1], [7, -1], [11, L]], [[2, -1], [8, 1], [10, L]], [[5, -1], [11, 1]], [[4, -1], [10, 1]],
];

/** Macierz 12 na 12 pręta połączonego sztywno na obu końcach. */
export function macierzPreta(L: number, EA: number, GJ: number, c: Podatnosc, dziala: Dziala): Float64Array {
  const k = new Float64Array(R * R);
  const sprezyna = (a: number, wartosc: number) => {
    k[a * R + a] = k[(a + 6) * R + a + 6] = wartosc;
    k[a * R + a + 6] = k[(a + 6) * R + a] = -wartosc;
  };
  if (dziala.wzdluz) sprezyna(0, EA / L);
  if (dziala.skret) sprezyna(3, GJ / L);
  const S = podatnoscKonca(c, L);
  odwroc(S);
  const [G, H] = [wiersze(L), kolumny(L)];
  for (let f = 0; f < 4; f++) {
    if (!(f % 2 === 0 ? dziala.pion : dziala.bok)) continue;
    for (let d = 0; d < 4; d++) {
      const r = S[f * 4 + d]!;
      if (r === 0 || !(d % 2 === 0 ? dziala.pion : dziala.bok)) continue;
      for (const [i, h] of H[f]!) for (const [j, g] of G[d]!) k[i * R + j]! += h * r * g;
    }
  }
  return k;
}

// --- Końce ---

/** Ruch końca pręta, który węzeł puszcza albo trzyma sprężyście, usunięty z macierzy. */
interface Usuniety {
  r: number;
  /** Sztywność połączenia. 0 = przegub. */
  sprezyna: number;
  /** Zero, gdy tego ruchu nie trzyma już nic, także sam pręt. */
  przekatna: number;
  /** Wiersz macierzy z chwili usunięcia. */
  wiersz: Float64Array;
}

export interface Kondensacja {
  k: Float64Array;
  usuniete: Usuniety[];
  /** Ruchy, przy których pręt nie stawia oporu, choć węzły stoją. */
  luzne: number[];
}

/** @param sprezyny po jednej na ruch końca, nieskończoność = połączony sztywno */
export function kondensuj(pelna: Float64Array, sprezyny: Float64Array): Kondensacja {
  const k = pelna.slice();
  const usuniete: Usuniety[] = [];
  const luzne: number[] = [];
  for (let r = 0; r < R; r++) {
    const s = sprezyny[r]!;
    const pierwotna = pelna[r * R + r]!;
    if (s === Infinity || pierwotna === 0) continue;
    const w = k.slice(r * R, (r + 1) * R);
    const p = w[r]! + s;
    // Ujemna przekątna to nie luz, tylko pręt ściskany ponad swoją siłę krytyczną.
    if (Math.abs(p) <= 1e-11 * pierwotna) {
      luzne.push(r);
      usuniete.push({ r, sprezyna: 0, przekatna: 0, wiersz: w });
      for (let i = 0; i < R; i++) k[r * R + i] = k[i * R + r] = 0;
      continue;
    }
    usuniete.push({ r, sprezyna: s, przekatna: p, wiersz: w });
    for (let i = 0; i < R; i++) {
      if (i === r) continue;
      const c = w[i]! / p;
      if (c !== 0) for (let j = 0; j < R; j++) if (j !== r) k[i * R + j]! -= c * w[j]!;
      k[i * R + r] = k[r * R + i] = s * c;
    }
    k[r * R + r] = s - (s * s) / p;
  }
  return { k, usuniete, luzne };
}

/**
 * Siły wyjściowe pręta z przegubami z sił pręta utwierdzonego, w miejscu.
 * @param zapis tu trafia siła, którą miał każdy usunięty ruch, potrzebna do `ruchKoncow`
 */
export function kondensujSily(usuniete: readonly Usuniety[], f: Float64Array, zapis: Float64Array): void {
  usuniete.forEach(({ r, sprezyna, przekatna, wiersz }, nr) => {
    const fr = f[r]!;
    zapis[nr] = fr;
    if (przekatna === 0) { f[r] = 0; return; }
    const c = fr / przekatna;
    if (c !== 0) for (let i = 0; i < R; i++) if (i !== r) f[i]! -= wiersz[i]! * c;
    f[r] = sprezyna * c;
  });
}

/** Ruchy końców pręta z ruchów węzłów, w miejscu. */
export function ruchKoncow(usuniete: readonly Usuniety[], d: Float64Array, zapis: Float64Array): void {
  for (let nr = usuniete.length - 1; nr >= 0; nr--) {
    const { r, sprezyna, przekatna, wiersz } = usuniete[nr]!;
    // Ruch, którego nic nie trzyma i nic nie wymusza, zostaje taki jak w węźle.
    if (przekatna === 0) continue;
    let s = sprezyna * d[r]! - zapis[nr]!;
    for (let j = 0; j < R; j++) if (j !== r) s -= wiersz[j]! * d[j]!;
    d[r] = s / przekatna;
  }
}

// --- Pole wzdłuż pręta ---

/** Stan przekroju: N, V, M, T, V_bok, M_bok, u, w, w_bok, φ, ψ, ψ_bok. */
export const STAN = 12;

/** Obciążenie jednego pręta w jednym przypadku. */
export interface ObciazeniePreta {
  /** Siły i momenty skupione na początku każdego przedziału i na końcu pręta, po `SKLADOWE` liczb. */
  skoki: Float64Array | null;
  /** Obciążenie na początku przedziału i jego przyrost na metr, po 2·`SKLADOWE` liczb. */
  ciagle: Float64Array | null;
  /** Swobodne wydłużenie i krzywizny od ogrzania. */
  wydluzenie: number;
  krzywizna: number;
  krzywiznaBok: number;
}

/** Przegląda pręt od początku do końca. `stan` wchodzi z początkiem, a wychodzi z końcem pręta. Wielomiany trafiają do `W` od miejsca `gdzie`. */
export function przejdz(
  { EA, GJ }: Pick<CechyPreta, 'EA' | 'GJ'>, c: Podatnosc, granice: Float64Array, o: ObciazeniePreta | null, stan: Float64Array, W: Float64Array | null, gdzie: number,
): void {
  const ile = granice.length - 1;
  const { c11, c12, c22, s, sBok } = c;
  const skoki = o?.skoki ?? null;
  const ciagle = o?.ciagle ?? null;
  const [eT, kT, kbT] = [o?.wydluzenie ?? 0, o?.krzywizna ?? 0, o?.krzywiznaBok ?? 0];
  let [N, V, M, T, B, C, u, w, b, f, p, r] = stan as unknown as [number, number, number, number, number, number, number, number, number, number, number, number];
  const skok = (j: number) => {
    if (!skoki) return;
    const i = j * SKLADOWE;
    N -= skoki[i]!;
    V -= skoki[i + 1]!;
    B -= skoki[i + 2]!;
    T -= skoki[i + 3]!;
    C += skoki[i + 4]!;
    M += skoki[i + 5]!;
  };
  for (let j = 0; j < ile; j++) {
    skok(j);
    const h = granice[j + 1]! - granice[j]!;
    const i = 2 * j * SKLADOWE;
    const z = ciagle !== null;
    const [n0, q0, b0, t0, d0, m0] = z ? [ciagle[i]!, ciagle[i + 1]!, ciagle[i + 2]!, ciagle[i + 3]!, ciagle[i + 4]!, ciagle[i + 5]!] : [0, 0, 0, 0, 0, 0];
    const [n1, q1, b1, t1, d1, m1] = z ? [ciagle[i + 6]!, ciagle[i + 7]!, ciagle[i + 8]!, ciagle[i + 9]!, ciagle[i + 10]!, ciagle[i + 11]!] : [0, 0, 0, 0, 0, 0];
    // Momenty: M' = V + m, więc współczynniki przy t, t² i t³.
    const [Ma, Mb, Mc] = [V + m0, (m1 - q0) / 2, -q1 / 6];
    const [Ca, Cb, Cc] = [B + d0, (d1 - b0) / 2, -b1 / 6];
    // ψ' = -κ.
    const [p1, p2, p3, p4] = [-(c11 * M + c12 * C + kT), -(c11 * Ma + c12 * Ca) / 2, -(c11 * Mb + c12 * Cb) / 3, -(c11 * Mc + c12 * Cc) / 4];
    const [r1, r2, r3, r4] = [-(c12 * M + c22 * C + kbT), -(c12 * Ma + c22 * Ca) / 2, -(c12 * Mb + c22 * Cb) / 3, -(c12 * Mc + c22 * Cc) / 4];
    const u1 = N / EA + eT;
    const f1 = T / GJ;
    const w1 = p + s * V;
    const w2 = (p1 - s * q0) / 2;
    const w3 = (p2 - (s * q1) / 2) / 3;
    const v1 = r + sBok * B;
    const v2 = (r1 - sBok * b0) / 2;
    const v3 = (r2 - (sBok * b1) / 2) / 3;
    if (W) {
      const g = gdzie + j * NA_PRZEDZIAL;
      W[g] = N; W[g + 1] = -n0; W[g + 2] = -n1 / 2;
      W[g + 6] = V; W[g + 7] = -q0; W[g + 8] = -q1 / 2;
      W[g + 12] = M; W[g + 13] = Ma; W[g + 14] = Mb; W[g + 15] = Mc;
      W[g + 18] = T; W[g + 19] = -t0; W[g + 20] = -t1 / 2;
      W[g + 24] = B; W[g + 25] = -b0; W[g + 26] = -b1 / 2;
      W[g + 30] = C; W[g + 31] = Ca; W[g + 32] = Cb; W[g + 33] = Cc;
      W[g + 36] = u; W[g + 37] = u1; W[g + 38] = -n0 / (2 * EA); W[g + 39] = -n1 / (6 * EA);
      W[g + 42] = w; W[g + 43] = w1; W[g + 44] = w2; W[g + 45] = w3; W[g + 46] = p3 / 4; W[g + 47] = p4 / 5;
      W[g + 48] = b; W[g + 49] = v1; W[g + 50] = v2; W[g + 51] = v3; W[g + 52] = r3 / 4; W[g + 53] = r4 / 5;
      W[g + 54] = f; W[g + 55] = f1; W[g + 56] = -t0 / (2 * GJ); W[g + 57] = -t1 / (6 * GJ);
    }
    u += h * (u1 + h * (-n0 / (2 * EA) - (h * n1) / (6 * EA)));
    f += h * (f1 + h * (-t0 / (2 * GJ) - (h * t1) / (6 * GJ)));
    w += h * (w1 + h * (w2 + h * (w3 + h * (p3 / 4 + (h * p4) / 5))));
    b += h * (v1 + h * (v2 + h * (v3 + h * (r3 / 4 + (h * r4) / 5))));
    p += h * (p1 + h * (p2 + h * (p3 + h * p4)));
    r += h * (r1 + h * (r2 + h * (r3 + h * r4)));
    M += h * (Ma + h * (Mb + h * Mc));
    C += h * (Ca + h * (Cb + h * Cc));
    N -= h * (n0 + (h * n1) / 2);
    V -= h * (q0 + (h * q1) / 2);
    B -= h * (b0 + (h * b1) / 2);
    T -= h * (t0 + (h * t1) / 2);
  }
  skok(ile);
  stan[0] = N; stan[1] = V; stan[2] = M; stan[3] = T; stan[4] = B; stan[5] = C;
  stan[6] = u; stan[7] = w; stan[8] = b; stan[9] = f; stan[10] = p; stan[11] = r;
}

/** Ruch końca pręta ze stanu przekroju, w kolejności `RUCHY_PRETA`. */
const ruchZeStanu = (s: Float64Array): readonly number[] => [s[6]!, -s[7]!, s[8]!, s[9]!, -s[11]!, -s[10]!];

/**
 * Siły, którymi węzły muszą trzymać oba końce utwierdzonego pręta pod obciążeniem. Pręt odkształca się najpierw swobodnie od początku,
 * a potem jego koniec wraca na miejsce.
 */
export function silyWyjsciowe(dziala: Dziala, k: Float64Array, przejdzOdPoczatku: (stan: Float64Array) => void): Float64Array {
  const s = new Float64Array(STAN);
  przejdzOdPoczatku(s);
  const d = ruchZeStanu(s);
  const f = new Float64Array(R);
  const czynne = [dziala.wzdluz, dziala.pion, dziala.bok, dziala.skret, dziala.bok, dziala.pion];
  const naKoncu = [s[0]!, -s[1]!, s[4]!, s[3]!, s[5]!, s[2]!];
  for (let i = 0; i < 6; i++) if (czynne[i]) f[6 + i] = naKoncu[i]!;
  for (let i = 0; i < R; i++) for (let j = 0; j < 6; j++) if (czynne[j]) f[i]! -= k[i * R + 6 + j]! * d[j]!;
  return f;
}

/** Stan początku pręta z ruchów jego końców `d` i sił na nich `q`. */
export function stanPoczatku(d: Float64Array, q: Float64Array, s: Float64Array): void {
  s[0] = -q[0]!; s[1] = q[1]!; s[2] = -q[5]!; s[3] = -q[3]!; s[4] = -q[2]!; s[5] = -q[4]!;
  s[6] = d[0]!; s[7] = -d[1]!; s[8] = d[2]!; s[9] = d[3]!; s[10] = -d[5]!; s[11] = -d[4]!;
}

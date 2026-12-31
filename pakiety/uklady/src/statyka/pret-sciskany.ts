/**
 * Pręt z siłą podłużną, która działa na jego ugięcie: teoria drugiego rzędu. Równania są te same co w `pret.ts`, tylko moment dostaje jeszcze
 * siłę podłużną na przechyleniu osi: M' = V + m - N·w'. Siła N jest znana z poprzedniego kroku, więc równania zostają liniowe.
 *
 * Rozwiązanie to szereg potęgowy. Jego kolejne wyrazy wynikają z poprzednich, więc obciążenie, ścinanie i siła zmienna na długości nie wymagają
 * osobnych wzorów, a macierz pręta jest dokładna: jeden pręt wystarcza, bez dzielenia na elementy. Długi odcinek dzielimy tylko po to, żeby
 * szereg szybko się zbiegał.
 */
import type { PretModelu } from '../model.ts';
import { NA_PRZEDZIAL, SKLADOWE, STAN, WIELKOSCI, WSPOLCZYNNIKI, type ObciazeniePreta } from './pret.ts';

const R = 12;
/** Tyle wyrazów szeregu wystarcza do zaokrągleń, gdy k·h nie przekracza `KROK_SZEREGU`, gdzie k² = N/EI. */
const WYRAZY = 14;
const KROK_SZEREGU = 0.8;
/** W wyniku zostaje wielomian piątego stopnia. Przy tak krótkim przedziale różni się od szeregu o mniej niż 10⁻⁷. */
export const KROK_WYKRESU = 0.25;

/** Siła podłużna w każdym przedziale pręta: współczynniki przy t⁰, t¹ i t², kN, dodatnia = rozciąganie. */
export type SilaPodluzna = Float64Array;

/** Największa podatność pręta na zginanie w kierunkach, które ma. */
export const podatnoscZginania = ({ podatnosc: c, dziala }: PretModelu): number => Math.max(dziala.pion ? c.c11 : 0, dziala.bok ? c.c22 : 0) + Math.abs(c.c12);

/** Długość, na której k·h ma podaną wartość. */
export const dlugoscFali = (p: PretModelu, N: number, kh: number): number => kh / Math.sqrt(Math.abs(N) * podatnoscZginania(p) || 1e-300);

const [V, M, B, C, W_, P, BOK, RR] = Array.from({ length: 8 }, () => new Float64Array(WYRAZY + 2)) as [Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array, Float64Array];

const suma = (a: Float64Array, h: number): number => {
  let v = 0;
  for (let r = WYRAZY + 1; r >= 0; r--) v = v * h + a[r]!;
  return v;
};

/** Ten sam przebieg co `przejdz` w `pret.ts`, tylko z siłą `N`. @param mnoznik ile razy większa jest siła podłużna */
export function przejdzZSila(
  p: PretModelu, granice: Float64Array, sila: SilaPodluzna, mnoznik: number, o: ObciazeniePreta | null, stan: Float64Array, W: Float64Array | null, gdzie: number,
): void {
  const { cechy: { EA, GJ }, podatnosc: { c11, c12, c22, s, sBok } } = p;
  const { skoki, ciagle, wydluzenie: eT, krzywizna: kT, krzywiznaBok: kbT } = o ?? { skoki: null, ciagle: null, wydluzenie: 0, krzywizna: 0, krzywiznaBok: 0 };
  const ile = granice.length - 1;
  const skok = (j: number) => {
    if (!skoki) return;
    const i = j * SKLADOWE;
    stan[0]! -= skoki[i]!;
    stan[1]! -= skoki[i + 1]!;
    stan[4]! -= skoki[i + 2]!;
    stan[3]! -= skoki[i + 3]!;
    stan[5]! += skoki[i + 4]!;
    stan[2]! += skoki[i + 5]!;
  };
  for (let j = 0; j < ile; j++) {
    skok(j);
    const dlugosc = granice[j + 1]! - granice[j]!;
    const [S0, S1, S2] = [mnoznik * sila[3 * j]!, mnoznik * sila[3 * j + 1]!, mnoznik * sila[3 * j + 2]!];
    const najwieksza = Math.max(Math.abs(S0), Math.abs(S0 + dlugosc * (S1 + dlugosc * S2)));
    const kawalki = W ? 1 : Math.max(1, Math.ceil(dlugosc / dlugoscFali(p, najwieksza, KROK_SZEREGU)));
    const h = dlugosc / kawalki;
    const i = 2 * j * SKLADOWE;
    for (let k = 0; k < kawalki; k++) {
      const x0 = k * h;
      // Obciążenie na początku kawałka i jego przyrost na metr.
      let [n0, q0, b0, t0, d0, m0, n1, q1, b1, t1, d1, m1] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      if (ciagle) {
        [n1, q1, b1, t1, d1, m1] = [ciagle[i + 6]!, ciagle[i + 7]!, ciagle[i + 8]!, ciagle[i + 9]!, ciagle[i + 10]!, ciagle[i + 11]!];
        [n0, q0, b0] = [ciagle[i]! + x0 * n1, ciagle[i + 1]! + x0 * q1, ciagle[i + 2]! + x0 * b1];
        [t0, d0, m0] = [ciagle[i + 3]! + x0 * t1, ciagle[i + 4]! + x0 * d1, ciagle[i + 5]! + x0 * m1];
      }
      const [s0, s1, s2] = [S0 + x0 * (S1 + x0 * S2), S1 + 2 * x0 * S2, S2];
      V[0] = stan[1]!; V[1] = -q0; V[2] = -q1 / 2;
      B[0] = stan[4]!; B[1] = -b0; B[2] = -b1 / 2;
      M[0] = stan[2]!; C[0] = stan[5]!; W_[0] = stan[7]!; BOK[0] = stan[8]!; P[0] = stan[10]!; RR[0] = stan[11]!;
      /** Współczynniki przechylenia osi w' i w_bok'. */
      let [w0, w1, w2, v0, v1, v2] = [0, 0, 0, 0, 0, 0];
      for (let r = 0; r <= WYRAZY; r++) {
        [w2, w1, w0] = [w1, w0, P[r]! + (r < 3 ? s * V[r]! : 0)];
        [v2, v1, v0] = [v1, v0, RR[r]! + (r < 3 ? sBok * B[r]! : 0)];
        const c = 1 / (r + 1);
        W_[r + 1] = w0 * c;
        BOK[r + 1] = v0 * c;
        M[r + 1] = ((r < 3 ? V[r]! : 0) + (r === 0 ? m0 : r === 1 ? m1 : 0) - s0 * w0 - s1 * w1 - s2 * w2) * c;
        C[r + 1] = ((r < 3 ? B[r]! : 0) + (r === 0 ? d0 : r === 1 ? d1 : 0) - s0 * v0 - s1 * v1 - s2 * v2) * c;
        P[r + 1] = -(c11 * M[r]! + c12 * C[r]! + (r === 0 ? kT : 0)) * c;
        RR[r + 1] = -(c12 * M[r]! + c22 * C[r]! + (r === 0 ? kbT : 0)) * c;
      }
      const [N, T, u, f] = [stan[0]!, stan[3]!, stan[6]!, stan[9]!];
      if (W) {
        const wyrazy = { N: [N, -n0, -n1 / 2], V: V.subarray(0, 3), M, T: [T, -t0, -t1 / 2], Vbok: B.subarray(0, 3), Mbok: C, u: [u, N / EA + eT, -n0 / (2 * EA), -n1 / (6 * EA)], w: W_, wbok: BOK, fi: [f, T / GJ, -t0 / (2 * GJ), -t1 / (6 * GJ)] };
        WIELKOSCI.forEach((co, nr) => { for (let r = 0; r < WSPOLCZYNNIKI; r++) W[gdzie + j * NA_PRZEDZIAL + nr * WSPOLCZYNNIKI + r] = wyrazy[co][r] ?? 0; });
      }
      stan[6] = u + h * (N / EA + eT + h * (-n0 / (2 * EA) - (h * n1) / (6 * EA)));
      stan[9] = f + h * (T / GJ + h * (-t0 / (2 * GJ) - (h * t1) / (6 * GJ)));
      [stan[7], stan[8], stan[10], stan[11], stan[2], stan[5]] = [suma(W_, h), suma(BOK, h), suma(P, h), suma(RR, h), suma(M, h), suma(C, h)];
      stan[0] = N - h * (n0 + (h * n1) / 2);
      stan[1]! -= h * (q0 + (h * q1) / 2);
      stan[4]! -= h * (b0 + (h * b1) / 2);
      stan[3] = T - h * (t0 + (h * t1) / 2);
    }
  }
  skok(ile);
}

/** Rozwiązuje A·X = Y eliminacją z wyborem największego wyrazu, w miejscu. Obie macierze wierszami, X zostaje w `Y`. */
function rozwiazMala(A: Float64Array, Y: Float64Array, n: number, kolumn: number): void {
  for (let k = 0; k < n; k++) {
    let naj = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]!) > Math.abs(A[naj * n + k]!)) naj = i;
    if (naj !== k) {
      for (let j = 0; j < n; j++) [A[k * n + j], A[naj * n + j]] = [A[naj * n + j]!, A[k * n + j]!];
      for (let j = 0; j < kolumn; j++) [Y[k * kolumn + j], Y[naj * kolumn + j]] = [Y[naj * kolumn + j]!, Y[k * kolumn + j]!];
    }
    const p = 1 / A[k * n + k]!;
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const c = A[i * n + k]! * p;
      if (c === 0) continue;
      for (let j = k; j < n; j++) A[i * n + j]! -= c * A[k * n + j]!;
      for (let j = 0; j < kolumn; j++) Y[i * kolumn + j]! -= c * Y[k * kolumn + j]!;
    }
    for (let j = 0; j < kolumn; j++) Y[k * kolumn + j]! *= p;
    for (let j = k; j < n; j++) A[k * n + j]! *= p;
  }
}

/** Miejsca w stanie przekroju: ruchy i siły zginania, a obok, którym ruchom końca pręta odpowiadają i z jakim znakiem. */
const ZGINANIE = [
  { plaszczyzna: 'pion', ruch: 7, sila: 1, ruchKonca: 1, znakRuchu: -1, znakPoczatku: 1, znakKonca: -1 },
  { plaszczyzna: 'pion', ruch: 10, sila: 2, ruchKonca: 5, znakRuchu: -1, znakPoczatku: -1, znakKonca: 1 },
  { plaszczyzna: 'bok', ruch: 8, sila: 4, ruchKonca: 2, znakRuchu: 1, znakPoczatku: -1, znakKonca: 1 },
  { plaszczyzna: 'bok', ruch: 11, sila: 5, ruchKonca: 4, znakRuchu: -1, znakPoczatku: -1, znakKonca: 1 },
] as const;

/** Macierz 12 na 12 pręta z siłą podłużną, połączonego sztywno na obu końcach. */
export function macierzZSila(p: PretModelu, granice: Float64Array, sila: SilaPodluzna, mnoznik: number): Float64Array {
  const { L, cechy: { EA, GJ }, dziala } = p;
  const k = new Float64Array(R * R);
  const sprezyna = (a: number, wartosc: number) => {
    k[a * R + a] = k[(a + 6) * R + a + 6] = wartosc;
    k[a * R + a + 6] = k[(a + 6) * R + a] = -wartosc;
  };
  if (dziala.wzdluz) sprezyna(0, EA / L);
  if (dziala.skret) sprezyna(3, GJ / L);
  const z = ZGINANIE.filter((q) => dziala[q.plaszczyzna]);
  const n = z.length;
  if (n === 0) return k;
  const stan = new Float64Array(STAN);
  /** Jak stan na końcu zależy od ruchów i sił na początku. Wiersze to ruchy, a potem siły na końcu. */
  const [ruchOdRuchu, ruchOdSily, silaOdRuchu, silaOdSily] = [new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n)];
  for (const [skad, doRuchu, doSily] of [['ruch', ruchOdRuchu, silaOdRuchu], ['sila', ruchOdSily, silaOdSily]] as const) {
    z.forEach((q, c) => {
      stan.fill(0);
      stan[q[skad]] = 1;
      przejdzZSila(p, granice, sila, mnoznik, null, stan, null, 0);
      z.forEach((r, i) => { doRuchu[i * n + c] = stan[r.ruch]!; doSily[i * n + c] = stan[r.sila]!; });
    });
  }
  // Siły na początku, przy których koniec trafia tam, gdzie ma: f = S⁻¹·(d_koniec - A·d_początek). Prawa strona ma kolumny [początek | koniec].
  const f = new Float64Array(n * 2 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) f[i * 2 * n + j] = -ruchOdRuchu[i * n + j]!;
    f[i * 2 * n + n + i] = 1;
  }
  rozwiazMala(ruchOdSily, f, n, 2 * n);
  z.forEach((r, i) => {
    for (let c = 0; c < 2 * n; c++) {
      const zrodlo = z[c % n]!;
      const kolumna = zrodlo.ruchKonca + (c < n ? 0 : 6);
      let naKoncu = c < n ? silaOdRuchu[i * n + c]! : 0;
      for (let j = 0; j < n; j++) naKoncu += silaOdSily[i * n + j]! * f[j * 2 * n + c]!;
      k[r.ruchKonca * R + kolumna] = r.znakPoczatku * zrodlo.znakRuchu * f[i * 2 * n + c]!;
      k[(r.ruchKonca + 6) * R + kolumna] = r.znakKonca * zrodlo.znakRuchu * naKoncu;
    }
  });
  // Macierz jest symetryczna, a szereg gubi ostatnie cyfry po obu stronach inaczej.
  for (let i = 0; i < R; i++) for (let j = 0; j < i; j++) k[i * R + j] = k[j * R + i] = (k[i * R + j]! + k[j * R + i]!) / 2;
  return k;
}

/**
 * Macierz geometryczna z zajęć: pręt wygina się jak wielomian trzeciego stopnia, a siła jest na nim stała. Dodaje ją się do zwykłej macierzy.
 * @param N kN, dodatnia = rozciąganie
 */
export function macierzGeometryczna({ L, dziala }: Pick<PretModelu, 'L' | 'dziala'>, N: number): Float64Array {
  const k = new Float64Array(R * R);
  const [a, b, c, d] = [(6 * N) / (5 * L), N / 10, (2 * N * L) / 15, (-N * L) / 30];
  const wpisz = (w: number, f: number, znak: 1 | -1) => {
    for (const [i, j, v] of [
      [w, w, a], [w, w + 6, -a], [w + 6, w + 6, a], [w, f, znak * b], [w, f + 6, znak * b], [w + 6, f, -znak * b], [w + 6, f + 6, -znak * b], [f, f, c], [f, f + 6, d], [f + 6, f + 6, c],
    ] as const) k[i * R + j] = k[j * R + i] = v;
  };
  if (dziala.pion) wpisz(1, 5, 1);
  if (dziala.bok) wpisz(2, 4, -1);
  return k;
}

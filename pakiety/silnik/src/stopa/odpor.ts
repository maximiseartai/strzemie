/**
 * Odpór gruntu pod sztywną stopą. Naprężenie zmienia się po płaszczyźnie, a grunt nie ciągnie, więc tam, gdzie wychodzi ujemne, stopa się
 * odrywa i jest zero: σ = max(0; p0 + L·x_L + B·x_B).
 *
 * Trzy liczby płaszczyzny wynikają z trzech równań równowagi. Rozwiązanie jest najniższym punktem wypukłej funkcji ½∫σ² − V·p(e), więc jest
 * jedno, a metoda Newtona z krótszym krokiem w razie potrzeby zawsze do niego dochodzi. Jej macierz to pole i momenty dociskanej części.
 * Siła w rdzeniu dociska całą podstawę i wtedy pierwszy krok jest już dokładny.
 */
import { calka, momentyPola, prostokat, przytnij, wartosc, type Calka, type RozkladNacisku, type PunktRzutu } from './pole.ts';
import { KIERUNKI_STOPY, type WKierunkach } from './dane.ts';

export interface Odpor {
  /** kN i m od środka podstawy. */
  V: number;
  e: WKierunkach<number>;
  /** Ważna na części dociskanej, poza nią σ = 0. */
  plaszczyzna: RozkladNacisku;
  /** W narożach podstawy, kPa: od (−L, −B) przeciwnie do ruchu wskazówek. */
  naroza: (PunktRzutu & { sigma: number })[];
  max: number;
  min: number;
  /** Część podstawy, która dociska grunt, i jaki to ułamek całej. */
  docisk: PunktRzutu[];
  udzial: number;
}

/** Bliżej krawędzi naprężenie rośnie bez granic, a stopa się przewraca. */
const NAJDALEJ = 0.4999;

/** @returns null = siła nie dociska stopy albo wypada poza podstawę, więc równowagi nie ma */
export function odporGruntu({ L, B }: WKierunkach<number>, V: number, e: WKierunkach<number>): Odpor | null {
  const [u, w] = [e.L / L, e.B / B];
  if (!(V > 0) || !(Math.abs(u) < NAJDALEJ && Math.abs(w) < NAJDALEJ)) return null;
  const { p0, L: pL, B: pB } = plaszczyznaJednostkowa(u, w);
  const srednie = V / (L * B);
  const plaszczyzna = { p0: srednie * p0, L: (srednie * pL) / L, B: (srednie * pB) / B };
  const rzut = prostokat([-L / 2, L / 2], [-B / 2, B / 2]);
  const naroza = rzut.map((q) => ({ ...q, sigma: Math.max(0, wartosc(plaszczyzna, q)) }));
  const cala = Math.abs(u) + Math.abs(w) <= 1 / 6;
  const docisk = cala ? rzut : przytnij(rzut, plaszczyzna);
  return {
    V, e, plaszczyzna, naroza, docisk,
    max: Math.max(...naroza.map((n) => n.sigma)), min: Math.min(...naroza.map((n) => n.sigma)),
    udzial: cala ? 1 : momentyPola(docisk).A / (L * B),
  };
}

/** Wypadkowa odporu na wskazanej części podstawy. */
export const odporNa = ({ plaszczyzna, udzial }: Odpor, czesc: readonly PunktRzutu[]): Calka =>
  calka(plaszczyzna, udzial === 1 ? czesc : przytnij(czesc, plaszczyzna));

const KWADRAT = prostokat([-0.5, 0.5], [-0.5, 0.5]);

/** Podstawa 1 × 1 i siła 1 w punkcie (u, w). */
function plaszczyznaJednostkowa(u: number, w: number): RozkladNacisku {
  const calosc = { p0: 1, L: 12 * u, B: 12 * w };
  if (Math.abs(u) + Math.abs(w) <= 1 / 6) return calosc;
  const stan = (p: RozkladNacisku) => {
    const docisk = przytnij(KWADRAT, p);
    const { R, M } = calka(p, docisk);
    return { p, docisk, F: (p.p0 * R + p.L * M.L + p.B * M.B) / 2 - (p.p0 + p.L * u + p.B * w), g: [R - 1, M.L - u, M.B - w] as const };
  };
  const pomnoz = (p: RozkladNacisku, t: number): RozkladNacisku => ({ p0: t * p.p0, L: t * p.L, B: t * p.B });
  // Skala, przy której funkcja jest ujemna. Skoro dalej tylko maleje, dociskana część nigdy nie zniknie.
  const q = stan(calosc);
  let s = stan(pomnoz(calosc, wartosc(calosc, { L: u, B: w }) / (2 * (q.F + wartosc(calosc, { L: u, B: w })))));
  for (let i = 0; i < 100; i++) {
    const blad = Math.hypot(...s.g);
    if (blad < 1e-14) break;
    const [d0, dL, dB] = rozwiaz3(momentyPola(s.docisk), s.g);
    const krok = (t: number) => stan({ p0: s.p.p0 - t * d0, L: s.p.L - t * dL, B: s.p.B - t * dB });
    const rosnie = (n: typeof s) => n.F > s.F + 1e-12 * Math.abs(s.F);
    let t = 1;
    let nowy = krok(t);
    while (rosnie(nowy) && t > 1e-6) nowy = krok(t /= 2);
    // Przy samym rozwiązaniu zostaje już tylko szum zaokrągleń.
    if (rosnie(nowy) || (blad < 1e-9 && Math.hypot(...nowy.g) >= blad)) break;
    s = nowy;
  }
  return s.p;
}

/** Układ z macierzą [A SL SB; SL ILL ILB; SB ILB IBB]. */
function rozwiaz3({ A, SL, SB, ILL, IBB, ILB }: ReturnType<typeof momentyPola>, [a, b, c]: readonly [number, number, number]): [number, number, number] {
  const [m00, m01, m02] = [ILL * IBB - ILB * ILB, SB * ILB - SL * IBB, SL * ILB - SB * ILL];
  const [m11, m12, m22] = [A * IBB - SB * SB, SL * SB - A * ILB, A * ILL - SL * SL];
  const w = A * m00 + SL * m01 + SB * m02;
  return [(m00 * a + m01 * b + m02 * c) / w, (m01 * a + m11 * b + m12 * c) / w, (m02 * a + m12 * b + m22 * c) / w];
}

/** Pole efektywne według 6.5.4: siła stoi w jego środku, a naprężenie jest na nim stałe. */
export interface PoleEfektywne extends WKierunkach<number> {
  A: number;
}
export function poleEfektywne(rzut: WKierunkach<number>, e: WKierunkach<number>, lawa: boolean): PoleEfektywne {
  const [L, B] = KIERUNKI_STOPY.map((k) => Math.max(0, rzut[k] - 2 * Math.abs(e[k]))) as [number, number];
  return lawa ? { L: 1, B, A: B } : { L, B, A: L * B };
}

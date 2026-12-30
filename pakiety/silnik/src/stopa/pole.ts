/** Wielokąty w rzucie stopy i całki z naprężenia, które zmienia się po płaszczyźnie. m i kPa, więc całki są w kN i kNm. */
import type { WKierunkach } from './dane.ts';

export type PunktRzutu = WKierunkach<number>;
/** Naprężenie w punkcie to p0 + L·x_L + B·x_B. */
export interface RozkladNacisku extends WKierunkach<number> {
  p0: number;
}
export interface Calka {
  R: number;
  /** ∫p·x dA względem środka podstawy. */
  M: WKierunkach<number>;
}

export const wartosc = (p: RozkladNacisku, q: PunktRzutu): number => p.p0 + p.L * q.L + p.B * q.B;

export const prostokat = (L: readonly [number, number], B: readonly [number, number]): PunktRzutu[] =>
  [{ L: L[0], B: B[0] }, { L: L[1], B: B[0] }, { L: L[1], B: B[1] }, { L: L[0], B: B[1] }];

/** Część wielokąta wypukłego, na której płaszczyzna jest nieujemna. */
export function przytnij(wielokat: readonly PunktRzutu[], p: RozkladNacisku): PunktRzutu[] {
  const wynik: PunktRzutu[] = [];
  wielokat.forEach((a, i) => {
    const b = wielokat[(i + 1) % wielokat.length]!;
    const [fa, fb] = [wartosc(p, a), wartosc(p, b)];
    if (fa >= 0) wynik.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      wynik.push({ L: a.L + t * (b.L - a.L), B: a.B + t * (b.B - a.B) });
    }
  });
  return wynik;
}

/** Pole i momenty geometryczne wielokąta obiegającego przeciwnie do ruchu wskazówek. */
export interface MomentyPola {
  A: number;
  SL: number;
  SB: number;
  ILL: number;
  IBB: number;
  ILB: number;
}

export function momentyPola(w: readonly PunktRzutu[]): MomentyPola {
  const m = { A: 0, SL: 0, SB: 0, ILL: 0, IBB: 0, ILB: 0 };
  for (let i = 0; i < w.length; i++) {
    const a = w[i]!;
    const b = w[(i + 1) % w.length]!;
    const c = a.L * b.B - b.L * a.B;
    m.A += c / 2;
    m.SL += ((a.L + b.L) * c) / 6;
    m.SB += ((a.B + b.B) * c) / 6;
    m.ILL += ((a.L * a.L + a.L * b.L + b.L * b.L) * c) / 12;
    m.IBB += ((a.B * a.B + a.B * b.B + b.B * b.B) * c) / 12;
    m.ILB += ((a.L * b.B + 2 * a.L * a.B + 2 * b.L * b.B + b.L * a.B) * c) / 24;
  }
  return m;
}

export function calka(p: RozkladNacisku, w: readonly PunktRzutu[]): Calka {
  const m = momentyPola(w);
  return {
    R: p.p0 * m.A + p.L * m.SL + p.B * m.SB,
    M: { L: p.p0 * m.SL + p.L * m.ILL + p.B * m.ILB, B: p.p0 * m.SB + p.L * m.ILB + p.B * m.IBB },
  };
}

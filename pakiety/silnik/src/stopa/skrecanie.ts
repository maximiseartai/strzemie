import type { SilyStopy, WKierunkach } from './dane.ts';

export interface SkrecanieStopy {
  T: number;
  promien: number;
  naSile: number;
}

export function sredniPromien({ L, B }: WKierunkach<number>): number {
  const [p, q] = [L / 2, B / 2];

  return Math.hypot(p, q) / 3 + (p ** 2 / (6 * q)) * Math.asinh(q / p) + (q ** 2 / (6 * p)) * Math.asinh(p / q);
}

export function skrecanieStopy({ T = 0 }: SilyStopy, docisk: WKierunkach<number>): SkrecanieStopy | null {
  if (T === 0) return null;
  const promien = docisk.L > 0 && docisk.B > 0 ? sredniPromien(docisk) : 0;

  return { T: Math.abs(T), promien, naSile: promien > 0 ? Math.abs(T) / promien : Infinity };
}

export function sumaSil(lista: readonly { sily: SilyStopy; k: number }[]): SilyStopy {
  const suma = (f: (s: SilyStopy) => number): number => lista.reduce((razem, { sily, k }) => razem + k * f(sily), 0);
  const T = suma((s) => s.T ?? 0);

  return { V: suma((s) => s.V), H: { L: suma((s) => s.H.L), B: suma((s) => s.H.B) }, M: { L: suma((s) => s.M.L), B: suma((s) => s.M.B) }, ...(T !== 0 && { T }) };
}

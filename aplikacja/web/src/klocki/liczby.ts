/** Liczby na tej stronie mają cztery cyfry znaczące, tyle ile na kartce. */
import { zapis } from '../format.ts';

export function cyfry(v: number): string {
  if (!Number.isFinite(v)) return '∞';
  if (Math.abs(v) < 5e-4) return '0';
  // Rząd wielkości po zaokrągleniu, bo 9,99999 to na ekranie 10,00, a nie 10,000.
  return zapis(v, Math.min(3, Math.max(0, 3 - Math.floor(Math.log10(Math.abs(Number(v.toPrecision(4))))))));
}
/** Milimetry w centymetrach: pierwsza, druga, trzecia i czwarta potęga. */
export const cm = (v: number, potega: 1 | 2 | 3 | 4 = 1): string => cyfry(v / 10 ** potega);
/** Naprężenie, MPa. */
export const mpa = (v: number): string => zapis(v, Math.abs(v) >= 100 ? 1 : 2);

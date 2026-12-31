/** Liczby na tej stronie mają cztery cyfry znaczące, tyle ile na kartce. */
import { zapis } from '../format.ts';
import { miejscaDlaCyfr } from '@strzemie/silnik/zapis';

export function cyfry(v: number): string {
  if (!Number.isFinite(v)) return '∞';
  if (Math.abs(v) < 5e-4) return '0';

  return zapis(v, miejscaDlaCyfr(v, 4, 3));
}
/** Milimetry w centymetrach: pierwsza, druga, trzecia i czwarta potęga. */
export const cm = (v: number, potega: 1 | 2 | 3 | 4 = 1): string => cyfry(v / 10 ** potega);
/** Naprężenie, MPa. */
export const mpa = (v: number): string => zapis(v, Math.abs(v) >= 100 ? 1 : 2);

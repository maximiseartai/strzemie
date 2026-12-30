/**
 * Osie programów, w których pion to Z: Robot, SAF, RFEM, SCIA. U nas pion to y, a z patrzy na czytelnika. X jest wspólne, więc Y ucieka
 * od czytelnika i obie trójki są prawoskrętne. Ta sama zamiana dotyczy osi pręta: nasze (x, y w górę przekroju, z) to ich (x, −y, z).
 */
import { osiePreta, wiersz, type Wektor, type Wezel } from '@strzemie/uklady';

export const naZwPionie = ([x, y, z]: Wektor): Wektor => [x, -z + 0, y];
export const zZwPionie = ([x, y, z]: Wektor): Wektor => [x, z, -y + 0];

export const plus = (a: Wektor, b: Wektor, c = 1): Wektor => [a[0] + c * b[0], a[1] + c * b[1], a[2] + c * b[2]];
export const razy = (a: Wektor, c: number): Wektor => [a[0] * c, a[1] * c, a[2] * c];
export const iloczyn = (a: Wektor, b: Wektor): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const wektorowo = (a: Wektor, b: Wektor): Wektor => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dlugosc = (a: Wektor): number => Math.hypot(...a);
export const jednostkowy = (a: Wektor): Wektor => razy(a, 1 / dlugosc(a));

/** Obrót przekroju w stopniach, przy którym jego góra patrzy w kierunku `gora`, w naszych osiach globalnych. null = góra leży wzdłuż pręta. */
export function obrotPrzekroju(a: Wezel, b: Wezel, gora: Wektor): number | null {
  const { osie } = osiePreta(a, b);
  const [y0, z0] = [wiersz(osie, 1), wiersz(osie, 2)];
  const [c, s] = [iloczyn(gora, y0), -iloczyn(gora, z0)];
  if (Math.hypot(c, s) < 1e-6 * dlugosc(gora)) return null;
  const kat = (Math.atan2(s, c) * 180) / Math.PI;
  const okragly = Math.round(kat);
  return Math.abs(kat - okragly) < 1e-9 ? okragly + 0 : kat;
}

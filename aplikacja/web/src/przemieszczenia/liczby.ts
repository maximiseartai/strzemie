/** Liczby na tym ekranie mają cztery cyfry znaczące, jak na kartce. Przemieszczenia stoją nad EI i w milimetrach. */
import { czteryCyfry, type Kierunek } from '@strzemie/metody';

export const W4 = czteryCyfry;
export const zJednostka = (v: number, jednostka: string): string => `${W4(v)}${jednostka ? `\u202f${jednostka}` : ''}`;
/** Wartości obciążeń i wymiary: tyle cyfr, ile wpisano. */
export const dana = (v: number, jednostka = ''): string => zJednostka(Number(v.toPrecision(6)), jednostka);

export const JEDNOSTKA_RUCHU: Record<Kierunek, string> = { poziomo: 'mm', pionowo: 'mm', obrot: 'mrad' };
/** m i rad na mm i mrad. */
export const ruch = (v: number, k: Kierunek): string => zJednostka(Math.abs(v) < 1e-9 ? 0 : 1000 * v, JEDNOSTKA_RUCHU[k]);

const STRONY: Record<Kierunek, readonly [string, string]> = { poziomo: ['w prawo', 'w lewo'], pionowo: ['w dół', 'w górę'], obrot: ['zgodnie z zegarem', 'przeciwnie do zegara'] };
/** Wartość bez znaku i słowo, które mówi, w którą stronę. */
export function ruchSlowami(v: number, k: Kierunek): { liczba: string; strona: string } {
  const zero = Math.abs(v) < 1e-9;
  return { liczba: ruch(Math.abs(v), k), strona: zero ? '' : STRONY[k][v > 0 ? 0 : 1] };
}
export const NAZWA_KIERUNKU: Record<Kierunek, string> = { poziomo: 'poziomo', pionowo: 'pionowo', obrot: 'obrót' };
/** Litera przemieszczenia z zajęć: u w poziomie, v w pionie, φ obrót. */
export const LITERA: Record<Kierunek, string> = { poziomo: 'u', pionowo: 'v', obrot: String.raw`\varphi` };
export const LITERA_TEKST: Record<Kierunek, string> = { poziomo: 'u', pionowo: 'v', obrot: 'φ' };

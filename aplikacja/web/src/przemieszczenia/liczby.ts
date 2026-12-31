/** Liczby na tym ekranie mają cztery cyfry znaczące, jak na kartce. Przemieszczenia stoją nad EI i w milimetrach. */
import { czteryCyfry, rodzajKierunku, stronaKierunku, WZAJEMNY, type Kierunek } from '@strzemie/metody';
import { doCyfr } from '@strzemie/silnik/zapis';

export const W4 = czteryCyfry;
export const zJednostka = (v: number, jednostka: string): string => `${W4(v)}${jednostka ? `\u202f${jednostka}` : ''}`;
/** Wartości obciążeń i wymiary: tyle cyfr, ile wpisano. */
export const dana = (v: number, jednostka = ''): string => zJednostka(doCyfr(v, 6), jednostka);

export const jednostkaRuchu = (k: Kierunek): string => (rodzajKierunku(k) === 'obrot' ? 'mrad' : 'mm');
/** m i rad na mm i mrad. */
export const ruch = (v: number, k: Kierunek): string => zJednostka(Math.abs(v) < 1e-9 ? 0 : 1000 * v, jednostkaRuchu(k));

const STRONY = { poziomo: ['w prawo', 'w lewo'], pionowo: ['w dół', 'w górę'], obrot: ['zgodnie z zegarem', 'przeciwnie do zegara'] };
/** Wartość bez znaku i słowo, które mówi, w którą stronę. */
export function ruchSlowami(v: number, k: Kierunek): { liczba: string; strona: string } {
  const zero = Math.abs(v) < 1e-9;
  return { liczba: ruch(Math.abs(v), k), strona: zero ? '' : k === WZAJEMNY ? 'między prętami' : STRONY[rodzajKierunku(k)][v > 0 ? 0 : 1]! };
}
/** Obrót przy przegubie ma w nazwie pręt, bo każda strona obraca się inaczej. */
export const nazwaKierunku = (k: Kierunek): string => (k === WZAJEMNY ? 'obrót wzajemny' : k === 'poziomo' || k === 'pionowo' ? k : `obrót${stronaKierunku(k) ? ` ${stronaKierunku(k)}` : ''}`);
/** Litera przemieszczenia z zajęć: u w poziomie, v w pionie, φ obrót, a Δφ to różnica obrotów w przegubie. Węzeł dopisuje się w indeksie. */
export const literaRuchu = (k: Kierunek): string => (k === 'poziomo' ? 'u' : k === 'pionowo' ? 'v' : k === WZAJEMNY ? 'Δφ' : 'φ');
export const literaTex = (k: Kierunek): string => {
  const pret = stronaKierunku(k);
  return literaRuchu(k).replace('Δ', String.raw`\Delta`).replace('φ', String.raw`\varphi`) + (pret ? String.raw`^{\text{${pret.replace(/[\\{}$&#^_%~]/g, ' ')}}}` : '');
};

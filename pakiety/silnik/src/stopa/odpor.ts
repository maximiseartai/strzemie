import { dociskPodstawy } from './docisk.ts';
import { calka, prostokat, przytnij, wartosc, type Calka, type RozkladNacisku, type PunktRzutu } from './pole.ts';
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

/** @returns null = siła nie dociska stopy albo wypada poza podstawę, więc równowagi nie ma */
export function odporGruntu({ L, B }: WKierunkach<number>, V: number, e: WKierunkach<number>): Odpor | null {
  const rzut = prostokat([-L / 2, L / 2], [-B / 2, B / 2]);
  const wynik = dociskPodstawy([rzut], V, e);

  if (!wynik) return null;

  const { plaszczyzna, dociskane, udzial } = wynik;
  const naroza = rzut.map((q) => ({ ...q, sigma: Math.max(0, wartosc(plaszczyzna, q)) }));

  return { V, e, plaszczyzna, naroza, docisk: dociskane[0]!, udzial, max: Math.max(...naroza.map((n) => n.sigma)), min: Math.min(...naroza.map((n) => n.sigma)) };
}

/** Wypadkowa odporu na wskazanej części podstawy. */
export const odporNa = ({ plaszczyzna, udzial }: Odpor, czesc: readonly PunktRzutu[]): Calka =>
  calka(plaszczyzna, udzial === 1 ? czesc : przytnij(czesc, plaszczyzna));

/** Pole efektywne według 6.5.4: siła stoi w jego środku, a naprężenie jest na nim stałe. */
export interface PoleEfektywne extends WKierunkach<number> {
  A: number;
}
export function poleEfektywne(rzut: WKierunkach<number>, e: WKierunkach<number>, lawa: boolean): PoleEfektywne {
  const [L, B] = KIERUNKI_STOPY.map((k) => Math.max(0, rzut[k] - 2 * Math.abs(e[k]))) as [number, number];
  return lawa ? { L: 1, B, A: B } : { L, B, A: L * B };
}

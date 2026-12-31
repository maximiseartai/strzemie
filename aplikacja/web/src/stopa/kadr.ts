/** Skąd patrzy kamera na stopę. Cała bryła z siłą i naciskiem mieści się w wolnym miejscu, a w trakcie ruchu obraz stoi. */
import type { IdWidoku } from '../scena/kadr.ts';
import { useUklad } from '../stan/uklad.ts';
import { jedz, KIERUNKI_KAMERY, rzut, useKamera, type Kamera } from '../uklad/kamera.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import { POBOCZE } from './bryla.ts';
import { glebokoscNacisku, nadStopa, nowaSkala, obraz, type Obraz } from './przestrzen.ts';
import { stanStopy, ustaw } from './stan.ts';

interface Wolne { lewo: number; prawo: number; gora: number; dol: number }
let wolne: Wolne = { lewo: 0, prawo: 800, gora: 0, dol: 600 };
let telefon = false;
export function ustawMiejsce(w: Wolne, t: boolean): void {
  wolne = w;
  telefon = t;
}

/** Strzałka siły i jej wartość stoją nad słupem, a liczba nacisku pod wykresem, px. Na telefonie każdy piksel wysokości należy do stopy. */
const STRZALKA = { duza: 72, mala: 40 } as const;
export const strzalka = (t: boolean): number => (t ? STRZALKA.mala : STRZALKA.duza);
/** Niżej jest tylko obok otwartej listy warunków na telefonie, a tam czyta się listę, px. */
export const NAJNIZSZY_RYSUNEK = 240;

function rogi(o: Obraz, skala: number): Punkt[] {
  const [p] = o.stopa.stopnie as [Obraz['stopa']['stopnie'][number]];
  const m = 0.6 * POBOCZE * Math.max(p.L, p.B);
  const naOkolo = (a: number, b: number, y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => ({ x: s! * a, y, z: t! * b }));
  const gleboko = glebokoscNacisku(o, skala)(Math.min(nowaSkala(o), skala));
  const s = o.stopa.przesuniecie;
  return [...naOkolo(p.L / 2 + m, p.B / 2 + m, 0), ...naOkolo(p.L / 2, p.B / 2, -gleboko), ...naOkolo(p.L / 2, p.B / 2, o.h), { x: s.L, y: o.h + nadStopa(o), z: s.B }];
}

function kadruj(o: Obraz, strona: Pick<Kamera, 'az' | 'el'>, skala: number): Kamera {
  const zero = { ...strona, s: 1, srodek: { x: 0, y: 0, z: 0 }, cx: 0, cy: 0 };
  const px = rogi(o, skala).map(rzut(zero));
  const [x0, x1, y0, y1] = [Math.min(...px.map((q) => q[0])), Math.max(...px.map((q) => q[0])), Math.min(...px.map((q) => q[1])), Math.max(...px.map((q) => q[1]))];
  const [boki, gora, dol] = [telefon ? 28 : 56, strzalka(telefon) + (telefon ? 24 : 40), telefon ? 20 : 28];
  const [szer, wys] = [wolne.prawo - wolne.lewo - 2 * boki, wolne.dol - wolne.gora - gora - dol];
  const s = Math.max(Math.min(szer / (x1 - x0), wys / Math.max(y1 - y0, 1e-6), 420), 10);
  return { ...zero, s, cx: (wolne.lewo + wolne.prawo) / 2 - (s * (x0 + x1)) / 2, cy: wolne.gora + gora + (wys - s * (y1 - y0)) / 2 - s * y0 };
}

const teraz = (): Obraz | null => { const { uklad } = useUklad.getState(); return uklad && obraz(uklad, stanStopy().kombinacja); };

export function pokazCalosc(odRazu = false): void {
  const o = teraz();
  if (!o) return;
  const { widok, skala } = stanStopy();
  jedz(kadruj(o, widok ? KIERUNKI_KAMERY[widok] : useKamera.getState(), skala), odRazu);
}
export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}

/** Czy całość widać i czy nie jest dużo mniejsza, niż mogłaby być. */
export function jestCalosc(): boolean {
  const o = teraz();
  if (!o) return true;
  const { skala } = stanStopy();
  const k = useKamera.getState();
  const px = rogi(o, skala).map(rzut(k));
  const w = 2;
  return px.every(([x, y]) => x > wolne.lewo - w && x < wolne.prawo + w && y > wolne.gora - w && y < wolne.dol + w) && k.s > 0.55 * kadruj(o, k, skala).s;
}
export const podjedzGdyTrzeba = (): void => { if (!jestCalosc()) pokazCalosc(); };

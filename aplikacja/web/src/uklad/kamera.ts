/** Z której strony i z jak bliska widać konstrukcję. Rzut jest równoległy, więc równe pręty są równe na ekranie, a wymiar w głąb da się odczytać. */
import { create } from 'zustand';
import type { IdWidoku } from '../scena/kadr.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import type { Os, Punkt } from '@strzemie/edycja/uklad';

export interface Kamera {
  /** Obrót wokół pionu i pochylenie, radiany. */
  az: number;
  el: number;
  /** Pikseli na metr. */
  s: number;
  /** Punkt konstrukcji, który stoi w miejscu (cx, cy) na ekranie. */
  srodek: Punkt;
  cx: number;
  cy: number;
}

export const KIERUNKI_KAMERY: Record<IdWidoku, { az: number; el: number }> = { bok: { az: 0, el: 0 }, przod: { az: Math.PI / 2, el: 0 }, gora: { az: 0, el: Math.PI / 2 }, start: { az: -0.6, el: 0.38 } };
export const PIERWSZA: Kamera = { ...KIERUNKI_KAMERY.bok, s: 60, srodek: { x: 3, y: 1.5, z: 0 }, cx: 700, cy: 400 };

/** Osie ekranu w przestrzeni: w prawo, w górę i ku patrzącemu. */
export interface OsieKamery {
  prawo: Punkt;
  gora: Punkt;
  oko: Punkt;
}
export function osieKamery({ az, el }: Pick<Kamera, 'az' | 'el'>): OsieKamery {
  const [sa, ca, se, ce] = [Math.sin(az), Math.cos(az), Math.sin(el), Math.cos(el)];
  return { prawo: { x: ca, y: 0, z: -sa }, gora: { x: -sa * se, y: ce, z: -ca * se }, oko: { x: sa * ce, y: se, z: ca * ce } };
}
export const iloczyn = (a: Punkt, b: Punkt): number => a.x * b.x + a.y * b.y + a.z * b.z;

export type Px = readonly [number, number];
export type Rzut = (p: Punkt) => Px;
/** Przelicza miejsca konstrukcji na piksele. */
export function rzut(k: Kamera): Rzut {
  const { prawo, gora } = osieKamery(k);
  return (p) => {
    const d = { x: p.x - k.srodek.x, y: p.y - k.srodek.y, z: p.z - k.srodek.z };
    return [k.cx + k.s * iloczyn(d, prawo), k.cy - k.s * iloczyn(d, gora)];
  };
}
/** Kierunek w przestrzeni jako przesunięcie na ekranie, px na metr. */
export function rzutKierunku(k: Kamera, v: Punkt): Px {
  const { prawo, gora } = osieKamery(k);
  return [k.s * iloczyn(v, prawo), -k.s * iloczyn(v, gora)];
}
export const glebia = (k: Kamera, p: Punkt): number => iloczyn(p, osieKamery(k).oko);

/** Punkt płaszczyzny `os` = `wartosc` pod kursorem. null = płaszczyznę widać z krawędzi. */
export function naPlaszczyznie(k: Kamera, [x, y]: Px, os: Os, wartosc: number): Punkt | null {
  const { prawo, gora, oko } = osieKamery(k);
  if (Math.abs(oko[os]) < 1e-3) return null;
  const [a, b] = [(x - k.cx) / k.s, (k.cy - y) / k.s];
  const p = (q: Os) => k.srodek[q] + a * prawo[q] + b * gora[q];
  const t = (wartosc - p(os)) / oko[os];
  return { x: p('x') + t * oko.x, y: p('y') + t * oko.y, z: p('z') + t * oko.z, [os]: wartosc };
}

/** Czy widać więcej niż jedną ścianę. Dopiero wtedy trzecia oś ma na ekranie swój kierunek. */
export const zUkosa = ({ az, el }: Pick<Kamera, 'az' | 'el'>): boolean => Math.abs(Math.sin(2 * az)) > 0.05 || Math.abs(Math.sin(2 * el)) > 0.05;
/** Płaszczyzna, którą widać najbardziej na wprost. */
export function naWprost(k: Pick<Kamera, 'az' | 'el'>): Os {
  const { oko } = osieKamery(k);
  const [x, y, z] = [Math.abs(oko.x), Math.abs(oko.y), Math.abs(oko.z)];
  return z >= x - 1e-9 && z >= y - 1e-9 ? 'z' : y >= x ? 'y' : 'x';
}

// ---------------------------------------------------------------- ruch

export const useKamera = create<Kamera>(() => PIERWSZA);

const CZAS_MS = 240;
let klatka = 0;
const lagodnie = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export const zatrzymajKamere = (): void => cancelAnimationFrame(klatka);

/** Rusza z miejsca, w którym kamera teraz jest, więc nowy cel w połowie drogi nie robi skoku. */
export function jedz(cel: Kamera, od_razu = false, poDrodze?: () => void): void {
  zatrzymajKamere();
  if (od_razu || mniejRuchu()) {
    useKamera.setState(cel);
    poDrodze?.();
    return;
  }
  const [od, start] = [useKamera.getState(), performance.now()];
  const krok = (teraz: number) => {
    const u = Math.min(Math.max((teraz - start) / CZAS_MS, 0), 1);
    const t = lagodnie(u);
    const m = (a: number, b: number) => a + (b - a) * t;
    useKamera.setState({
      az: m(od.az, cel.az), el: m(od.el, cel.el), s: od.s * (cel.s / od.s) ** t, cx: m(od.cx, cel.cx), cy: m(od.cy, cel.cy),
      srodek: { x: m(od.srodek.x, cel.srodek.x), y: m(od.srodek.y, cel.srodek.y), z: m(od.srodek.z, cel.srodek.z) },
    });
    if (u < 1) klatka = requestAnimationFrame(krok);
    else poDrodze?.();
  };
  klatka = requestAnimationFrame(krok);
}

const [NAJMNIEJ, NAJWIECEJ] = [6, 600];
export function przesunKamere(dx: number, dy: number): void {
  zatrzymajKamere();
  useKamera.setState((k) => ({ cx: k.cx + dx, cy: k.cy + dy }));
}
/** Miejsce pod kursorem stoi. */
export function przybliz([x, y]: Px, razy: number): void {
  zatrzymajKamere();
  useKamera.setState((k) => {
    const s = Math.min(Math.max(k.s * razy, NAJMNIEJ), NAJWIECEJ);
    return { s, cx: x + ((k.cx - x) * s) / k.s, cy: y + ((k.cy - y) * s) / k.s };
  });
}
export const obroc = (az: number, el: number): void => {
  zatrzymajKamere();
  useKamera.setState({ az, el: Math.min(Math.max(el, -0.2), Math.PI / 2) });
};

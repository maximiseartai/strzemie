/**
 * Stopa w przestrzeni: gdzie leży każdy jej punkt i jak głęboko sięga wykres nacisku. Bierze to bryła i nakładka, więc uchwyt zawsze stoi na bryle.
 *
 * L leży wzdłuż x, B wzdłuż z, a spód stopy ma y = 0.
 */
import { naciskW, wymiarySlupa, type DaneStopy, type KombinacjaStopy, type Odpor, type PunktRzutu, type WynikStopy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import type { Punkt } from '@strzemie/edycja/uklad';
import { ktoreSily, policzona, slupZ, stopaZ, wysokosc, type Bryla, type Slup } from './model.ts';
import { numerKombinacji } from './stan.ts';
import { wymagane } from '@strzemie/silnik/krotki';
import { podstawaZ } from './podstawa.ts';

export interface Obraz {
  stopa: Bryla;
  slup: Slup;
  /** Boki słupa, m. */
  c: { L: number; B: number };
  h: number;
  /** null = stopy nie da się policzyć. */
  policzone: { dane: DaneStopy; wynik: WynikStopy; nr: number; k: KombinacjaStopy } | null;
  /** Siła w spodzie stopy i miejsce, w którym działa. */
  sila: { V: number; e: PunktRzutu } | null;
  /** null = siła wypada poza podstawę. */
  odpor: Odpor | null;
  /** Podany opór, kPa. Przy wzorach z załącznika D nie ma jednej liczby, z którą porównuje się nacisk. */
  granica: number | null;
}

export function obraz(u: Uklad, kombinacja: number | null): Obraz {
  const e = stopaZ(u);
  const slup = slupZ(u);
  const r = policzona(u);
  const wspolne = { stopa: e.stopa, slup, c: wymiarySlupa(slup), h: wysokosc(e.stopa), granica: e.grunt.rodzaj === 'opor' && (e.opcje?.rozklad ?? 'liniowy') === 'liniowy' ? e.grunt.q : null };
  if (!r.ok) return { ...wspolne, policzone: null, sila: null, odpor: null };
  const nr = numerKombinacji(u, kombinacja);
  const k = wymagane(r.wynik.kombinacje[nr], 'kombinacja');
  const { V, e: mimosrod, odpor } = k[ktoreSily(e)].efektywne;
  return { ...wspolne, policzone: { dane: r.dane, wynik: r.wynik, nr, k }, sila: V > 0 ? { V, e: mimosrod } : null, odpor };
}

function najdluzszy({ stopa }: Pick<Obraz, 'stopa'>): number {
  const p = podstawaZ(stopa);

  return Math.max(p.L, p.B);
}

/** Jak głęboko na rysunku sięga nacisk równy `skala`, m. */
export const glebokoscNacisku = (o: Obraz, skala: number): ((sigma: number) => number) => { const d = 0.3 * najdluzszy(o); return (sigma) => (d * sigma) / skala; };
/** Nacisk, od którego wykres ma pełną głębokość: największy z tego, co jest, i tego, co wolno. */
export const nowaSkala = ({ odpor, granica }: Obraz): number => Math.max(odpor?.max ?? 0, granica ?? 0, 1);
/** Kawałek słupa nad stopą, m. */
export const nadStopa = (o: Obraz): number => 0.3 * najdluzszy(o);

const NAJWIEKSZY_PRZECHYL = 0.14;
/**
 * Sztywna stopa wciska się w grunt tak jak wykres nacisku, a tam, gdzie wychodzi on ujemny, unosi się. Ile naprawdę, zależy od gruntu, którego
 * osiadania nie liczymy, więc to jest rysunek, a nie wynik.
 */
export function przechyl(o: Obraz, skala: number, wlaczony: boolean): (p: Punkt) => Punkt {
  if (!wlaczony || !o.sila) return (p) => p;
  const { odpor, sila: { e } } = o;
  const osiada = (0.05 * najdluzszy(o)) / skala;
  if (!odpor) {
    // Siła poza podstawą: stopa obraca się wokół krawędzi, za którą wypadła.
    const p = podstawaZ(o.stopa);
    const [u, w] = [Math.abs(e.L) / p.L, Math.abs(e.B) / p.B];
    const [tL, tB] = u >= w ? [-Math.sign(e.L) * NAJWIEKSZY_PRZECHYL, 0] : [0, -Math.sign(e.B) * NAJWIEKSZY_PRZECHYL];
    const krawedz = u >= w ? NAJWIEKSZY_PRZECHYL * (p.L / 2) : NAJWIEKSZY_PRZECHYL * (p.B / 2);
    return obrot(krawedz, tL, tB);
  }
  const { p0, L, B } = odpor.plaszczyzna;
  const nachylenie = osiada * Math.hypot(L, B);
  const x = nachylenie / NAJWIEKSZY_PRZECHYL;
  const f = x < 1e-9 ? 1 : Math.tanh(x) / x;
  return obrot(-osiada * f * p0, -osiada * f * L, -osiada * f * B);
}
/** Podnosi o w + tL·x + tB·z, a wyższe punkty odchyla o tyle samo, więc słup zostaje prostopadły do stopy. */
const obrot = (w: number, tL: number, tB: number) => ({ x, y, z }: Punkt): Punkt => ({ x: x - y * tL, y: y + w + tL * x + tB * z, z: z - y * tB });

export const naciskWPunkcie = (o: Odpor, p: PunktRzutu): number => Math.max(0, naciskW(o.plaszczyzna, p));

/** Obwód słupa odsunięty o `a`, z zaokrąglonymi rogami, przycięty do krawędzi, m. */
export function odsuniety(bok: { L: number; B: number }, promien: number | null, srodek: PunktRzutu, a: number, granice: { L: number; B: number }): PunktRzutu[] {
  const NA_ROG = 8;
  const punkty: PunktRzutu[] = [];
  for (const [i, [sL, sB]] of ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).entries()) {
    for (let j = 0; j <= NA_ROG; j++) {
      const t = ((i + j / NA_ROG) * Math.PI) / 2;
      const [rog, r] = promien === null ? [{ L: (sL * bok.L) / 2, B: (sB * bok.B) / 2 }, a] : [{ L: 0, B: 0 }, promien + a];
      const w = (k: 'L' | 'B', v: number) => Math.min(Math.max(srodek[k] + rog[k] + r * v, -granice[k] / 2), granice[k] / 2);
      punkty.push({ L: w('L', Math.cos(t)), B: w('B', Math.sin(t)) });
    }
  }
  return punkty;
}

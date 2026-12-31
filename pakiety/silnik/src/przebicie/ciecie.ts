import { kolejnePary, paryWKolo } from '../krotki.ts';
import type { PunktRzutu } from '../stopa/pole.ts';
import type { Kawalek } from './kawalki.ts';

export interface Bok {
  readonly od: PunktRzutu;
  readonly do: PunktRzutu;
}

export const NIC_M = 1e-9;

const NA_BRZEGU_M = 1e-7;

const PELNY = 2 * Math.PI;

export const roznica = (a: PunktRzutu, b: PunktRzutu): PunktRzutu => ({ L: a.L - b.L, B: a.B - b.B });

export const iloczyn = (a: PunktRzutu, b: PunktRzutu): number => a.L * b.L + a.B * b.B;

export const wektorowy = (a: PunktRzutu, b: PunktRzutu): number => a.L * b.B - a.B * b.L;

export const przesuniety = (p: PunktRzutu, wzdluz: PunktRzutu, o: number): PunktRzutu => ({ L: p.L + wzdluz.L * o, B: p.B + wzdluz.B * o });

export const odleglosc = (a: PunktRzutu, b: PunktRzutu): number => Math.hypot(a.L - b.L, a.B - b.B);

export const boki = (naroza: readonly PunktRzutu[]): Bok[] => paryWKolo(naroza).map(([od, dokad]) => ({ od, do: dokad }));

export function odlegloscOdBoku(p: PunktRzutu, { od, do: dokad }: Bok): number {
  const wzdluz = roznica(dokad, od);
  const t = Math.min(1, Math.max(0, iloczyn(roznica(p, od), wzdluz) / iloczyn(wzdluz, wzdluz)));

  return odleglosc(p, przesuniety(od, wzdluz, t));
}

export function punktKawalka(k: Kawalek, t: number): PunktRzutu {
  if (k.rodzaj === 'odcinek') return przesuniety(k.od, roznica(k.do, k.od), t);
  const kat = k.kat[0] + (k.kat[1] - k.kat[0]) * t;

  return { L: k.s.L + k.r * Math.cos(kat), B: k.s.B + k.r * Math.sin(kat) };
}

function czesc(k: Kawalek, [t0, t1]: readonly [number, number]): Kawalek {
  if (k.rodzaj === 'odcinek') return { rodzaj: 'odcinek', od: punktKawalka(k, t0), do: punktKawalka(k, t1) };
  const [f, g] = k.kat;

  return { ...k, kat: [f + (g - f) * t0, f + (g - f) * t1] };
}

function przecieciaZProsta(k: Kawalek, { od, do: dokad }: Bok): number[] {
  const wzdluz = roznica(dokad, od);

  if (k.rodzaj === 'odcinek') {
    const mianownik = wektorowy(wzdluz, roznica(k.do, k.od));

    return Math.abs(mianownik) < NIC_M * NIC_M ? [] : [-wektorowy(wzdluz, roznica(k.od, od)) / mianownik];
  }

  const dlugosc = Math.hypot(wzdluz.L, wzdluz.B);
  const doProstej = wektorowy(wzdluz, roznica(k.s, od)) / dlugosc;

  if (Math.abs(doProstej) > k.r) return [];
  const [f, g] = k.kat;
  const faza = Math.atan2(wzdluz.L, -wzdluz.B);
  const polowa = Math.acos(-doProstej / k.r);

  return [faza + polowa, faza - polowa].flatMap((kat) => [-1, 0, 1, 2].map((obieg) => (kat + obieg * PELNY - f) / (g - f)));
}

export function podziel(k: Kawalek, ciecia: readonly Bok[], zostaje: (srodek: PunktRzutu) => boolean): Kawalek[] {
  const miejsca = [0, ...ciecia.flatMap((c) => przecieciaZProsta(k, c)).filter((t) => t > NIC_M && t < 1 - NIC_M).toSorted((a, b) => a - b), 1];
  const zakresy: [number, number][] = [];

  for (const [t0, t1] of kolejnePary(miejsca)) {
    if (t1 - t0 < NIC_M || !zostaje(punktKawalka(k, (t0 + t1) / 2))) continue;
    const poprzedni = zakresy.at(-1);

    if (poprzedni && t0 - poprzedni[1] < NIC_M) poprzedni[1] = t1;
    else zakresy.push([t0, t1]);
  }

  return zakresy.map((zakres) => (zakres[0] === 0 && zakres[1] === 1 ? k : czesc(k, zakres)));
}

export function wWielokacie(naroza: readonly PunktRzutu[], p: PunktRzutu): boolean {
  let wewnatrz = false;

  for (const bok of boki(naroza)) {
    if (odlegloscOdBoku(p, bok) < NA_BRZEGU_M) return true;
    const { od: a, do: b } = bok;

    if (a.B > p.B !== b.B > p.B && p.L < a.L + ((p.B - a.B) / (b.B - a.B)) * (b.L - a.L)) wewnatrz = !wewnatrz;
  }

  return wewnatrz;
}

export function odlegloscBokow(a: Bok, b: Bok): number {
  const strona = (bok: Bok, p: PunktRzutu): number => Math.sign(wektorowy(roznica(bok.do, bok.od), roznica(p, bok.od)));

  if (strona(a, b.od) * strona(a, b.do) < 0 && strona(b, a.od) * strona(b, a.do) < 0) return 0;

  return Math.min(odlegloscOdBoku(a.od, b), odlegloscOdBoku(a.do, b), odlegloscOdBoku(b.od, a), odlegloscOdBoku(b.do, a));
}

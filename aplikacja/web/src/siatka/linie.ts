import { bezZer } from '../uklad/rozmieszczenie.ts';
import { naPlaszczyznie, naWprost, osieKamery, rzut, rzutKierunku, zUkosa, type Kamera, type Px } from '../kamera/rzut.ts';
import type { Os, Punkt } from '@strzemie/edycja/uklad';
import { wymagane } from '@strzemie/silnik/krotki';

const KROKI_M = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50] as const;

const KROKI_LICZB_M = [0.05, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100] as const;

const WIELOKROTNOSCI = [1, 2, 5, 10, 20, 50, 100] as const;

const NAJGESCIEJ_PX = { mysz: 18, dotyk: 14 } as const;

const WPISANA_NAJGESCIEJ_PX = 8;

const MIEDZY_LICZBAMI_PX = 64;

const OSIE: readonly Os[] = ['x', 'y', 'z'];

export interface Rozstaw {
  podany: number | null;
  dotyk: boolean;
}

export const krokSiatki = (pikseliNaMetr: number, { podany, dotyk }: Rozstaw): number =>
  podany ?? KROKI_M.find((k) => k * pikseliNaMetr >= NAJGESCIEJ_PX[dotyk ? 'dotyk' : 'mysz']) ?? wymagane(KROKI_M[KROKI_M.length - 1], 'krok');

export const pikseliNaOsi = (k: Kamera, os: Os): number => Math.hypot(...rzutKierunku(k, { x: 0, y: 0, z: 0, [os]: 1 }));

const innePoza = (os: Os): readonly [Os, Os] => (os === 'x' ? ['y', 'z'] : os === 'y' ? ['x', 'z'] : ['x', 'y']);

export const pikseliNaPlaszczyznie = (k: Kamera, os: Os): number => Math.min(...innePoza(os).map((q) => pikseliNaOsi(k, q)));

export interface Plaszczyzna {
  os: Os;
  wartosc: number;
}

export type Zakres = Readonly<Record<Os, readonly [number, number]>>;

export interface PoleSiatki {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface Liczba {
  klucz: string;
  x: number;
  y: number;
  tekst: string;
  kotwica: 'start' | 'middle' | 'end';
}

export interface LinieSiatki {
  krok: number;
  drobne: string;
  grube: string;
  podklad: string | null;
  liczby: Liczba[];
}

export interface OpisSiatki {
  k: Kamera;
  plaszczyzna: Plaszczyzna;
  zakres: Zakres;
  poczatek: Punkt;
  pole: PoleSiatki;
  rozstaw: Rozstaw;
}

const f = (v: number): number => Math.round(v * 10) / 10;

const linia = (a: Px, b: Px): string => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;

const jestWielokrotnoscia = (v: number, krok: number): boolean => Math.abs(v / krok - Math.round(v / krok)) < 1e-6;

const wKrokach = (od: number, dokad: number, krok: number): number[] => {
  const pierwszy = Math.ceil(od / krok - 1e-6);

  return Array.from({ length: Math.max(0, Math.floor(dokad / krok + 1e-6) - pierwszy + 1) }, (_, i) => (pierwszy + i) * krok);
};

function kreslone(krok: number, pikseliNaMetr: number, podany: boolean): number {
  return podany ? krok * (WIELOKROTNOSCI.find((m) => m * krok * pikseliNaMetr >= WPISANA_NAJGESCIEJ_PX) ?? 100) : krok;
}

function coIleLiczba(krok: number, pikseliNaMetr: number, podany: boolean): number {
  const kandydaci = podany ? WIELOKROTNOSCI.map((m) => m * krok) : KROKI_LICZB_M.filter((v) => jestWielokrotnoscia(v, krok));

  return kandydaci.find((v) => v * pikseliNaMetr >= MIEDZY_LICZBAMI_PX) ?? wymagane(kandydaci.at(-1), 'kandydat');
}

const wspolrzedna = (os: Os, v: number, poczatek: Punkt): string => bezZer((os === 'z' ? -1 : 1) * (v - poczatek[os]) + 0);

function naWprostSiatka({ k, plaszczyzna: { os, wartosc }, poczatek, pole, rozstaw }: OpisSiatki): LinieSiatki {
  const krok = kreslone(krokSiatki(k.s, rozstaw), k.s, rozstaw.podany !== null);
  const gruby = coIleLiczba(krok, k.s, rozstaw.podany !== null);
  const [a, b] = [wymagane(naPlaszczyznie(k, [pole.x0, pole.y0], os, wartosc), 'punkt na płaszczyźnie'), wymagane(naPlaszczyznie(k, [pole.x1, pole.y1], os, wartosc), 'punkt na płaszczyźnie')];
  const E = rzut(k);
  const wynik: LinieSiatki = { krok, drobne: '', grube: '', podklad: null, liczby: [] };

  for (const q of innePoza(os)) {
    const [dx, dy] = rzutKierunku(k, { x: 0, y: 0, z: 0, [q]: 1 });
    const pozioma = Math.abs(dx) > Math.abs(dy);

    for (const v of wKrokach(Math.min(a[q], b[q]) - poczatek[q], Math.max(a[q], b[q]) - poczatek[q], krok)) {
      const [x, y] = E({ ...a, [q]: v + poczatek[q] });
      const kreska = pozioma ? linia([x, pole.y0], [x, pole.y1]) : linia([pole.x0, y], [pole.x1, y]);

      if (!jestWielokrotnoscia(v, gruby)) {
        wynik.drobne += kreska;
        continue;
      }

      wynik.grube += kreska;
      const tekst = wspolrzedna(q, v + poczatek[q], poczatek);

      if (pozioma) wynik.liczby.push({ klucz: `${q}${tekst}`, x: f(x), y: pole.y0 + 16, tekst, kotwica: 'middle' });
      else wynik.liczby.push({ klucz: `${q}${tekst}`, x: pole.x0 + 8, y: f(y) + 4, tekst, kotwica: 'start' });
    }
  }

  return { ...wynik, liczby: wynik.liczby.filter(({ x, y, kotwica }) => (kotwica === 'middle' ? x > pole.x0 + 40 && x < pole.x1 - 16 : y > pole.y0 + 32 && y < pole.y1 - 8)) };
}

function zUkosaSiatka({ k, plaszczyzna: { os, wartosc }, zakres, poczatek, rozstaw }: OpisSiatki): LinieSiatki {
  const skala = pikseliNaPlaszczyznie(k, os);
  const krok = kreslone(krokSiatki(skala, rozstaw), skala, rozstaw.podany !== null);
  const gruby = coIleLiczba(krok, skala, rozstaw.podany !== null);
  const [a, b] = innePoza(os);
  const zaokraglony = (q: Os) => [Math.floor((zakres[q][0] - poczatek[q]) / gruby) * gruby + poczatek[q], Math.ceil((zakres[q][1] - poczatek[q]) / gruby) * gruby + poczatek[q]] as const;
  const [A, B] = [zaokraglony(a), zaokraglony(b)];
  const P = (va: number, vb: number): Px => rzut(k)({ x: 0, y: 0, z: 0, [os]: wartosc, [a]: va, [b]: vb });
  const wynik: LinieSiatki = { krok, drobne: '', grube: '', podklad: [P(A[0], B[0]), P(A[1], B[0]), P(A[1], B[1]), P(A[0], B[1])].map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${f(x)} ${f(y)}`).join('').concat('Z'), liczby: [] };

  for (const q of [a, b]) {
    const [wzdluz, wPoprzek] = q === a ? [A, B] : [B, A];
    const punkt = (v: number, w: number): Px => (q === a ? P(v, w) : P(w, v));
    const [dx, dy] = rzutKierunku(k, { x: 0, y: 0, z: 0, [q]: 1 });
    const pionowa = Math.abs(dy) > 2 * Math.abs(dx);
    const srodek = (wzdluz[0] + wzdluz[1]) / 2;
    const [p0, p1] = [punkt(srodek, wPoprzek[0]), punkt(srodek, wPoprzek[1])];
    const brzeg = (pionowa ? p0[0] < p1[0] : p0[1] > p1[1]) ? wPoprzek[0] : wPoprzek[1];
    const naZewnatrz = Math.sign(brzeg === wPoprzek[0] ? p0[0] - p1[0] : p1[0] - p0[0]) || 1;

    for (const v of wKrokach(wzdluz[0] - poczatek[q], wzdluz[1] - poczatek[q], krok)) {
      const kreska = linia(punkt(v + poczatek[q], wPoprzek[0]), punkt(v + poczatek[q], wPoprzek[1]));

      if (!jestWielokrotnoscia(v, gruby)) {
        wynik.drobne += kreska;
        continue;
      }

      wynik.grube += kreska;
      const [x, y] = punkt(v + poczatek[q], brzeg);
      const tekst = wspolrzedna(q, v + poczatek[q], poczatek);

      if (pionowa) wynik.liczby.push({ klucz: `${q}${tekst}`, x: f(x) - 8, y: f(y) + 4, tekst, kotwica: 'end' });
      else wynik.liczby.push({ klucz: `${q}${tekst}`, x: f(x) + 6 * naZewnatrz, y: f(y) + 16, tekst, kotwica: naZewnatrz > 0 ? 'start' : 'end' });
    }
  }

  return wynik;
}

export function linieSiatki(o: OpisSiatki): LinieSiatki {
  const naKrawedzi = Math.abs(osieKamery(o.k).oko[o.plaszczyzna.os]) < 0.02;

  if (naKrawedzi) return { krok: krokSiatki(o.k.s, o.rozstaw), drobne: '', grube: '', podklad: null, liczby: [] };

  return zUkosa(o.k) ? zUkosaSiatka(o) : naWprostSiatka(o);
}

export function plaszczyznaTla(k: Kamera, podloga: number): Plaszczyzna {
  if (zUkosa(k)) return { os: 'y', wartosc: podloga };

  return { os: naWprost(k), wartosc: 0 };
}

const DOOKOLA = 0.25;

export function zakresWokol(punkty: readonly Punkt[], najmniej: number): Zakres {
  const os = (q: Os): readonly [number, number] => {
    const v = punkty.map((p) => p[q]);
    const [od, dokad] = [Math.min(...v), Math.max(...v)];
    const luz = Math.max(najmniej, DOOKOLA * (dokad - od));

    return [od - luz, dokad + luz];
  };

  const [x, y, z] = OSIE.map(os) as [readonly [number, number], readonly [number, number], readonly [number, number]];

  return { x, y, z };
}

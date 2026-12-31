import type { Uklad } from '@strzemie/uklady';
import { rzut, rzutKierunku, type Kamera } from '../kamera/rzut.ts';
import type { PoleTekstu } from '../ui/etykiety.ts';
import { linie, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { bezZer } from './rozmieszczenie.ts';
import { plaszczyznaPatrzenia } from './wspolrzedne.ts';

export interface OsieKonstrukcyjne {
  x: readonly number[];
  z: readonly number[];
}

export type OsPozioma = keyof OsieKonstrukcyjne;

export interface OsNaRysunku {
  nazwa: string;
  os: OsPozioma;
  od: Punkt;
  kolko: Punkt;
}

export const OSIE_NA_START: OsieKonstrukcyjne = { x: [0, 5, 10], z: [0, -4] };

const NAJWIECEJ_OSI = 50;

const ALFABET = 'ABCDEFGHIJKLMNOPRSTUWXYZ';

const ZAPIS = /^(?:(\d+)[x×*])?(\d+(?:[.,]\d+)?)$/i;

const ZA_KONSTRUKCJE_M = { linia: 0.6, kolko: 1.3 } as const;

const KOLKA_OBOK_SIEBIE_PX = 36;

export function rozstawy(tekst: string): number[] | null {
  const wynik: number[] = [];

  for (const kawalek of tekst.replace(/\s*([x×*])\s*/gi, '$1').trim().split(/[\s;+]+/).filter(Boolean)) {
    const [, ile = '1', odstep] = ZAPIS.exec(kawalek) ?? [];
    const v = Number(odstep?.replace(',', '.'));

    if (!(v > 0) || Number(ile) < 1 || wynik.length + Number(ile) >= NAJWIECEJ_OSI) return null;

    for (let i = 0; i < Number(ile); i++) wynik.push(v);
  }

  return wynik;
}

export function zRozstawow(tekst: string, os: OsPozioma, pierwsza = 0): readonly number[] | null {
  const odstepy = rozstawy(tekst);

  if (!odstepy) return null;

  const zwrot = os === 'z' ? -1 : 1;
  const osie = [pierwsza];

  for (const v of odstepy) osie.push(Math.round((osie.at(-1)! + zwrot * v) * 1000) / 1000 + 0);

  return osie;
}

export function naRozstawy(osie: readonly number[]): string {
  const grupy: { odstep: string; ile: number }[] = [];

  for (const odstep of osie.slice(1).map((v, i) => bezZer(Math.abs(v - osie[i]!)))) {
    const ostatnia = grupy.at(-1);

    if (ostatnia?.odstep === odstep) ostatnia.ile++;
    else grupy.push({ odstep, ile: 1 });
  }

  return grupy.map(({ odstep, ile }) => (ile > 1 ? `${ile}×${odstep}` : odstep)).join(' ');
}

export const nazwaOsi = (os: OsPozioma, nr: number): string => (os === 'x' ? String(nr + 1) : ALFABET[nr % ALFABET.length]! + (nr < ALFABET.length ? '' : String(Math.floor(nr / ALFABET.length))));

export const osieZeSlupow = (u: Uklad): OsieKonstrukcyjne => (u.wezly.length === 0 ? OSIE_NA_START : { x: linie(u, 'x'), z: linie(u, 'z').toReversed().map((v) => v + 0) });

export const polozeniaOsi = (osie: OsieKonstrukcyjne | null | undefined, os: Os): readonly number[] => (osie && os !== 'y' ? osie[os] : []);

export const naroznikiOsi = (osie: OsieKonstrukcyjne | null): Punkt[] => (osie ? osie.x.flatMap((x) => osie.z.map((z) => ({ x, y: 0, z }))) : []);

const zakres = (v: readonly number[]): readonly [number, number] => [Math.min(...v), Math.max(...v)];

export const promienKolka = (telefon: boolean): number => (telefon ? 10 : 11);

export function polaKolek(u: Uklad, k: Kamera, osie: OsieKonstrukcyjne | null, telefon: boolean): PoleTekstu[] {
  if (!osie) return [];

  const [E, r] = [rzut(k), promienKolka(telefon) + 1];

  return osieNaRysunku(u, k, osie).map(({ kolko }) => {
    const [x, y] = E(kolko);

    return { x0: x - r, x1: x + r, y0: y - r, y1: y + r };
  });
}

export function osieNaRysunku(u: Uklad, k: Kamera, osie: OsieKonstrukcyjne): OsNaRysunku[] {
  const punkty = [...u.wezly, ...naroznikiOsi(osie)];
  const [[x0, x1], [y0, y1], [z0, z1]] = [zakres(punkty.map((p) => p.x)), zakres(punkty.map((p) => p.y)), zakres(punkty.map((p) => p.z))];
  const { linia } = ZA_KONSTRUKCJE_M;

  const doKolka = (os: Os) => {
    const [ex, ey] = rzutKierunku(k, { x: 0, y: 0, z: 0, [os]: 1 });

    return Math.max(ZA_KONSTRUKCJE_M.kolko, KOLKA_OBOK_SIEBIE_PX / Math.max(Math.hypot(ex, ey), 1));
  };

  const nazwane = (os: OsPozioma, konce: (v: number) => Pick<OsNaRysunku, 'od' | 'kolko'>) => osie[os].map((v, nr) => ({ nazwa: nazwaOsi(os, nr), os, ...konce(v) }));
  const wprost = plaszczyznaPatrzenia(k);

  if (wprost === 'z') return nazwane('x', (x) => ({ od: { x, y: y0 - linia, z: z1 }, kolko: { x, y: y1 + doKolka('y'), z: z1 } }));

  if (wprost === 'x') return nazwane('z', (z) => ({ od: { x: x1, y: y0 - linia, z }, kolko: { x: x1, y: y1 + doKolka('y'), z } }));

  return [
    ...nazwane('x', (x) => ({ od: { x, y: y0, z: z1 + linia }, kolko: { x, y: y0, z: z0 - doKolka('z') } })),
    ...nazwane('z', (z) => ({ od: { x: x1 + linia, y: y0, z }, kolko: { x: x0 - doKolka('x'), y: y0, z } })),
  ];
}

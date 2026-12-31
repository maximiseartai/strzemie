import { naWprost, zUkosa, type Kamera } from '../kamera/rzut.ts';
import type { Os, Punkt } from '@strzemie/edycja/uklad';
import { bezZer } from './rozmieszczenie.ts';

type Litera = 'X' | 'Y' | 'Z';

interface OsWpisu {
  litera: Litera;
  os: Os;
  zwrot: 1 | -1;
  dodatnio: string;
  ujemnie: string;
}

export const OSIE_WPISU: readonly OsWpisu[] = [
  { litera: 'X', os: 'x', zwrot: 1, dodatnio: 'w prawo', ujemnie: 'w lewo' },
  { litera: 'Y', os: 'z', zwrot: -1, dodatnio: 'w głąb', ujemnie: 'ku sobie' },
  { litera: 'Z', os: 'y', zwrot: 1, dodatnio: 'w górę', ujemnie: 'w dół' },
];

export const naEkranieWspolrzedne = (p: Punkt): string => OSIE_WPISU.map(({ litera, os, zwrot }) => `${litera}\u00a0${bezZer(zwrot * p[os] + 0)}`).join('  ');

export function ktoreOsie(ile: number, plaszczyzna: Os): readonly OsWpisu[] {
  return ile >= 3 ? OSIE_WPISU : OSIE_WPISU.filter(({ os }) => os !== plaszczyzna);
}

export function zLiczb(od: Punkt, liczby: readonly number[], plaszczyzna: Os, jak: 'przesuniecie' | 'miejsce'): Punkt {
  const wynik = { ...od };

  for (const [i, { os, zwrot }] of ktoreOsie(liczby.length, plaszczyzna).entries()) {
    const v = liczby[i];

    if (v !== undefined) wynik[os] = zwrot * v + (jak === 'przesuniecie' ? od[os] : 0) + 0;
  }

  return wynik;
}

export const slowami = (liczby: readonly number[], plaszczyzna: Os): string =>
  ktoreOsie(liczby.length, plaszczyzna).flatMap(({ dodatnio, ujemnie }, i) => (liczby[i] === undefined ? [] : [`${bezZer(Math.abs(liczby[i]))} ${liczby[i] < 0 ? ujemnie : dodatnio}`])).join(', ');

export const zLiterami = (liczby: readonly number[], plaszczyzna: Os): string =>
  ktoreOsie(liczby.length, plaszczyzna).flatMap(({ litera }, i) => (liczby[i] === undefined ? [] : [`${litera}\u00a0${bezZer(liczby[i])}`])).join(', ');

export const literami = (ile: number, plaszczyzna: Os): string => ktoreOsie(ile, plaszczyzna).map(({ litera }) => litera).join(' ');

export const plaszczyznaPatrzenia = (k: Kamera): Os => (zUkosa(k) ? 'y' : naWprost(k));

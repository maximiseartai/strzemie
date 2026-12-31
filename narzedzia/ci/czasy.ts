import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Czasy } from './podzial.ts';

export const RODZAJE = ['testy', 'porownania', 'szybkosc', 'modele'] as const;

export type Rodzaj = (typeof RODZAJE)[number];

interface ZmierzonyCzas {
  readonly rodzaj: Rodzaj;
  readonly nazwa: string;
  readonly czasS: number;
}

export const PLIK_CZASOW = join(import.meta.dirname, 'czasy.json');

export const CZASY: Readonly<Record<Rodzaj, Czasy>> = JSON.parse(readFileSync(PLIK_CZASOW, 'utf8'));

const WIERSZ = new RegExp(String.raw`Czas\((${RODZAJE.join('|')})\): (.+): ([\d.]+) s$`, 'u');

export function wierszCzasu(rodzaj: Rodzaj, nazwa: string, czasS: number): string {
  return `Czas(${rodzaj}): ${nazwa}: ${czasS.toFixed(1)} s`;
}

export function czasyZDziennika(dziennik: string): ZmierzonyCzas[] {
  return dziennik.split('\n').flatMap((wiersz) => {
    const [, jaki, nazwa, czasS] = WIERSZ.exec(wiersz.trimEnd()) ?? [];

    const rodzaj = RODZAJE.find((znany) => znany === jaki);

    return rodzaj === undefined || nazwa === undefined ? [] : [{ rodzaj, nazwa, czasS: Number(czasS) }];
  });
}

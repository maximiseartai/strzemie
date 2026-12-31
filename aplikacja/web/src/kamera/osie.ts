import type { IdWidoku } from '../scena/kadr.ts';
import type { Os, Punkt } from '@strzemie/edycja/uklad';

export type Litera = 'X' | 'Y' | 'Z';

interface OsNaEkranie {
  litera: Litera;
  os: Os;
  kierunek: Punkt;
}

export const OSIE_XYZ: readonly OsNaEkranie[] = [
  { litera: 'X', os: 'x', kierunek: { x: 1, y: 0, z: 0 } },
  { litera: 'Y', os: 'z', kierunek: { x: 0, y: 0, z: -1 } },
  { litera: 'Z', os: 'y', kierunek: { x: 0, y: 1, z: 0 } },
];

export type WidokWzdluzOsi = Readonly<Record<Os, IdWidoku>>;

export const WZDLUZ_OSI: WidokWzdluzOsi = { x: 'przod', y: 'gora', z: 'bok' };

export const WZDLUZ_OSI_OBROCONE: WidokWzdluzOsi = { x: 'bok', y: 'gora', z: 'przod' };

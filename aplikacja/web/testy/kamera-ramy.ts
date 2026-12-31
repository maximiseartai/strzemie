import { ogladanyUklad, type SposobRysowania } from '../src/uklad/rozmieszczenie.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import type { Konstrukcje } from './kamera-wlasnosci.ts';

type Grupa = 'rama z projektu' | 'inne ramy płaskie' | 'kratownica i konstrukcje w przestrzeni';

const GRUPA = {
  projekt: 'rama z projektu',
  rama: 'inne ramy płaskie',
  pietra: 'inne ramy płaskie',
  luk: 'inne ramy płaskie',
  kratownica: 'kratownica i konstrukcje w przestrzeni',
  rama3d: 'kratownica i konstrukcje w przestrzeni',
  ruszt: 'kratownica i konstrukcje w przestrzeni',
} as const satisfies Record<IdZaczatku, Grupa>;

export const ramaZWykresem: Konstrukcje = {
  'Rama z wykresem': { utworz: (waski) => ogladanyUklad(zbudujZaczatek('rama'), { waski, nalozone: 84, zWymiarami: false }) },
};

const sposob = (waski: boolean): SposobRysowania => ({ waski, nalozone: 0, zWymiarami: true });

export const ramyZGrupy = (grupa: Grupa): Konstrukcje => Object.fromEntries(
  (Object.keys(ZACZATKI) as IdZaczatku[]).filter((id) => GRUPA[id] === grupa).map((id) => [ZACZATKI[id].nazwa, { utworz: (waski: boolean) => ogladanyUklad(zbudujZaczatek(id), sposob(waski)) }]),
);

import type { ZrodloLiczby } from '../liczba.ts';
import type { Projekt } from '../schemat.ts';
import type { PochodzenieZUkladu, Przypadek } from './belka.ts';

export type WartoscWRamie = (projekt: Projekt, przypadki: readonly Przypadek[]) => number;

export interface ZrodlaRamy {
  readonly coZmienia: (idObciazenia: string | null, wartosc: WartoscWRamie) => readonly ZrodloLiczby[];
  readonly coZmieniaPoRysach: (wartosc: WartoscWRamie) => readonly ZrodloLiczby[];
}

const zrodlaRam = new WeakMap<PochodzenieZUkladu, ZrodlaRamy>();

export function zapamietajRame(przypadki: readonly Przypadek[], zrodla: ZrodlaRamy): void {
  for (const { zUkladu } of przypadki) if (zUkladu) zrodlaRam.set(zUkladu, zrodla);
}

export function ramaPrzypadkow(przypadki: readonly Przypadek[]): ZrodlaRamy | null {
  for (const { zUkladu } of przypadki) {
    const zrodla = zUkladu && zrodlaRam.get(zUkladu);

    if (zrodla) return zrodla;
  }

  return null;
}

import { doMiejsc } from '../zapis.ts';
import { MIEJSCA_ZESTAWIENIA, zestawienieStali, type SpisStali } from './spis.ts';

export interface ElementZeStala {
  readonly sztuk: number;
  readonly spis: SpisStali;
}

export interface SrednicaRazem {
  readonly gatunek: string;
  readonly srednica: number;
  readonly masa: number;
}

export interface WierszZbiorczy {
  readonly wKolumnach: readonly (number | null)[];
  readonly masa: number;
}

export interface ZestawienieZbiorcze {
  readonly kolumny: readonly SrednicaRazem[];
  readonly wiersze: readonly WierszZbiorczy[];
  readonly masa: number;
}

const kg = (masa: number): number => doMiejsc(masa, MIEJSCA_ZESTAWIENIA.masa);

const suma = (liczby: readonly number[]): number => kg(liczby.reduce((s, v) => s + v, 0));

const klucz = ({ gatunek, srednica }: Pick<SrednicaRazem, 'gatunek' | 'srednica'>): string => `${gatunek}/${srednica}`;

export function zestawienieZbiorcze(elementy: readonly ElementZeStala[]): ZestawienieZbiorcze {
  const zArkuszy = elementy.map(({ sztuk, spis }) => new Map(zestawienieStali(spis).kolumny.map((k) => [klucz(k), { gatunek: k.gatunek, srednica: k.srednica, masa: kg(k.masa * sztuk) }])));
  const srednice = [...new Map(zArkuszy.flatMap((w) => [...w])).values()].toSorted((a, b) => a.gatunek.localeCompare(b.gatunek) || a.srednica - b.srednica);

  const wiersze = zArkuszy.map((w): WierszZbiorczy => {
    const wKolumnach = srednice.map((k) => w.get(klucz(k))?.masa ?? null);

    return { wKolumnach, masa: suma(wKolumnach.map((v) => v ?? 0)) };
  });

  return { wiersze, kolumny: srednice.map((k, i) => ({ ...k, masa: suma(wiersze.map((w) => w.wKolumnach[i] ?? 0)) })), masa: suma(wiersze.map((w) => w.masa)) };
}

import type { PolaJson } from '@strzemie/edycja/json';
import { BladNarzedzia, NARZEDZIA, nowePropozycje, type Odpowiedz, type Okno, type Polecenie, type WynikNarzedzia } from '@strzemie/narzedzia';
import { cudze, zdanie } from '@strzemie/narzedzia/zdanie';
import type { Wykonawca } from './mcp.ts';

export type DoWatku = { co: 'zlecenie'; nr: number; nazwa: string; argumenty: PolaJson; kto: string } | { co: 'okno'; nr: number; odpowiedz: Odpowiedz };

export type ZWatku = { co: 'wynik'; nr: number; wynik: WynikNarzedzia } | { co: 'blad'; nr: number; tresc: string; dlaAgenta: boolean } | { co: 'okno'; nr: number; zlecenie: number; polecenie: Polecenie };

export function wykonawcaNaMiejscu(okno: Okno): Wykonawca {
  const propozycje = nowePropozycje();

  return {
    wykonaj: async (nazwa, argumenty, zlecajacy) => {
      const n = NARZEDZIA.find((q) => q.nazwa === nazwa);

      if (!n) throw new BladNarzedzia(zdanie`Nie ma narzędzia ${cudze(nazwa)}.`);

      return n.wykonaj(argumenty, { ...zlecajacy, okno, propozycje });
    },
  };
}

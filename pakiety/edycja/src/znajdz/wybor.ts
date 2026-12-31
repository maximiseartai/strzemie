import type { Ceny, WariantBelki } from '@strzemie/uproszczony';
import type { Ocena } from './projekt.ts';
import { NAJSZERSZA, NAJWYZSZA, type Przekroj } from './siatka.ts';

export const CENY_PRZYKLADOWE: Ceny = { beton: { 20: 415, 25: 430, 30: 450, 35: 475, 40: 500, 45: 525, 50: 550 }, stal: 6, deskowanie: 90 };

export type Kryterium = 'koszt' | 'stal' | 'wysokosc';

export type Wskazany = `${number}x${number}x${number}`;

export interface Ograniczenia {
  h: number;
  b: number;
  beton: number | null;
}

export const BEZ_OGRANICZEN: Ograniczenia = { h: NAJWYZSZA, b: NAJSZERSZA, beton: null };

export const ILE = 6;

export const klucz = ({ fck, b, h }: Pick<Przekroj, 'fck' | 'b' | 'h'>): Wskazany => `${fck}x${b}x${h}`;

export const miesciSie = ({ fck, b, h }: Przekroj, o: Ograniczenia): boolean => h <= o.h && b <= o.b && (o.beton === null || fck === o.beton);

export interface Punkt extends Przekroj {
  wariant: WariantBelki;
  y: number;
}

export function punkty(przekroje: readonly Przekroj[], kryterium: Kryterium): Punkt[] {
  return przekroje.flatMap((p) => {
    const wariant = kryterium === 'stal' ? p.najmniejStali : p.najtansza;

    return wariant ? [{ ...p, wariant, y: kryterium === 'stal' ? wariant.stal : wariant.koszt }] : [];
  });
}

export interface Najlepsze {
  brzeg: Punkt[];
  lista: Punkt[];
  odrzucone: Punkt[];
  nieznane: Punkt[];
}

export function najlepsze(widoczne: readonly Punkt[], kryterium: Kryterium, ocena: (w: WariantBelki) => Ocena | undefined): Najlepsze {
  const nieznane = new Set<Punkt>();
  const odrzucone = new Set<Punkt>();

  const przechodzi = (p: Punkt): boolean => {
    const o = ocena(p.wariant);

    if (!o) nieznane.add(p);
    else if (o.przekroczone.length > 0) odrzucone.add(p);

    return !o || o.przekroczone.length === 0;
  };

  const kolejno = widoczne.toSorted((a, b) => (kryterium === 'wysokosc' ? a.h - b.h : 0) || a.y - b.y);
  const lista: Punkt[] = [];

  for (const p of kolejno) {
    if (lista.length === ILE) break;

    if (!lista.some((q) => q.b === p.b && q.h === p.h) && przechodzi(p)) lista.push(p);
  }

  const brzeg: Punkt[] = [];

  for (const p of widoczne.toSorted((a, b) => a.h - b.h || a.y - b.y)) {
    const ostatni = brzeg.at(-1);

    if ((!ostatni || (p.h > ostatni.h && p.y < ostatni.y)) && przechodzi(p)) brzeg.push(p);
  }

  return { brzeg, lista, odrzucone: [...odrzucone], nieznane: [...nieznane] };
}

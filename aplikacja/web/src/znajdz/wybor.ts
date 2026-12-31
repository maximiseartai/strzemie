/** Z przejrzanych przekrojów: te, które mieszczą się w ograniczeniach, brzeg chmury i lista najlepszych. */
import type { WariantBelki } from '@strzemie/uproszczony';
import type { Ocena } from '@strzemie/edycja/znajdz/projekt';
import type { Przekroj } from '@strzemie/edycja/znajdz/siatka';
import type { Kryterium, Ograniczenia, Wskazany } from './stan.ts';

/** Tyle najlepszych stoi na liście. */
export const ILE = 6;

export const klucz = ({ fck, b, h }: Pick<Przekroj, 'fck' | 'b' | 'h'>): Wskazany => `${fck}x${b}x${h}`;

export const miesciSie = ({ fck, b, h }: Przekroj, o: Ograniczenia): boolean => h <= o.h && b <= o.b && (o.beton === null || fck === o.beton);

/** Punkt na wykresie: przekrój ze zbrojeniem najlepszym według wybranego kryterium. */
export interface Punkt extends Przekroj {
  wariant: WariantBelki;
  /** Wielkość na osi pionowej: zł albo kg stali. */
  y: number;
}

export function punkty(przekroje: readonly Przekroj[], kryterium: Kryterium): Punkt[] {
  return przekroje.flatMap((p) => {
    const wariant = kryterium === 'stal' ? p.najmniejStali : p.najtansza;
    return wariant ? [{ ...p, wariant, y: kryterium === 'stal' ? wariant.stal : wariant.koszt }] : [];
  });
}

export interface Najlepsze {
  /** Od najniższej belki: każda następna jest wyższa, ale tańsza albo ma mniej stali. */
  brzeg: Punkt[];
  lista: Punkt[];
  odrzucone: Punkt[];
  /** Tych silnik jeszcze nie sprawdził, a od nich zależy brzeg albo lista. */
  nieznane: Punkt[];
}

/**
 * Najlepsze z podanych punktów. Odrzucone przez silnik nie liczą się, a niesprawdzone liczą się na próbę i trafiają też do `nieznane`.
 * Na liście każdy przekrój stoi raz, z najlepszym betonem.
 */
export function najlepsze(widoczne: readonly Punkt[], kryterium: Kryterium, ocena: (w: WariantBelki) => Ocena | undefined): Najlepsze {
  const nieznane = new Set<Punkt>();
  const odrzucone = new Set<Punkt>();
  const przechodzi = (p: Punkt): boolean => {
    const o = ocena(p.wariant);
    if (!o) nieznane.add(p);
    else if (o.przekroczone.length > 0) odrzucone.add(p);
    return !o || o.przekroczone.length === 0;
  };
  const kolejno = [...widoczne].sort((a, b) => (kryterium === 'wysokosc' ? a.h - b.h : 0) || a.y - b.y);
  const lista: Punkt[] = [];
  for (const p of kolejno) {
    if (lista.length === ILE) break;
    if (!lista.some((q) => q.b === p.b && q.h === p.h) && przechodzi(p)) lista.push(p);
  }
  const brzeg: Punkt[] = [];
  for (const p of [...widoczne].sort((a, b) => a.h - b.h || a.y - b.y)) {
    const ostatni = brzeg.at(-1);
    if ((!ostatni || (p.h > ostatni.h && p.y < ostatni.y)) && przechodzi(p)) brzeg.push(p);
  }
  return { brzeg, lista, odrzucone: [...odrzucone], nieznane: [...nieznane] };
}

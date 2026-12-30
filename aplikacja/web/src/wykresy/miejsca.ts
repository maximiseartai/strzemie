/** Miejsca, w których warto znać dokładne wartości: podpory, obciążenia i największe skutki. */
import type { Projekt } from '@strzemie/silnik';
import { ekstremum, type DaneWykresu } from './serie.ts';

export interface Miejsce {
  x: number;
  opis: string;
}

const NAJWIEKSZE = { M: 'największy moment', V: 'największa siła poprzeczna', N: 'największa siła podłużna', T: 'największe skręcanie', ugiecie: 'największe ugięcie' };

export function miejscaCharakterystyczne(projekt: Projekt, dane: readonly DaneWykresu[]): Miejsce[] {
  const L = projekt.belka.dlugosc;
  const wynik: Miejsce[] = [...projekt.belka.podpory]
    .sort((a, b) => a.x - b.x)
    .map((p) => ({ x: p.x, opis: `podpora ${p.id}` }));
  for (const o of projekt.obciazenia) {
    if (o.rodzaj === 'temperatura') continue;
    if ('x1' in o) {
      // Obciążenie na całej belce zaczyna się i kończy tam, gdzie ona, więc nie wnosi nowego miejsca.
      if (o.x1 > 0) wynik.push({ x: o.x1, opis: `początek: ${o.nazwa}` });
      if (o.x2 < L) wynik.push({ x: o.x2, opis: `koniec: ${o.nazwa}` });
    } else if (o.rodzaj === 'pojazd') {
      o.osie.forEach((os, i) => wynik.push({ x: o.x + os.dx, opis: `${o.nazwa}, oś ${i + 1}` }));
    } else {
      wynik.push({ x: o.x, opis: o.nazwa });
    }
  }
  for (const d of dane) {
    const szczyty = ([1, -1] as const).flatMap((znak) => ekstremum(d.x, znak > 0 ? d.max : d.min, znak) ?? []);
    const najwiekszy = Math.max(...szczyty.map((s) => Math.abs(s.wartosc)));
    for (const s of szczyty) if (Math.abs(s.wartosc) > 0.999 * najwiekszy) wynik.push({ x: s.x, opis: NAJWIEKSZE[d.wielkosc] });
  }
  return wynik.filter((m) => m.x >= 0 && m.x <= L);
}

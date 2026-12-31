import type { Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import type { Marginesy } from '../kamera/prawo.ts';
import { rownolegle, type Czesc, type OgladaneRownolegle } from '../kamera/rownolegla.ts';
import { trojkatyZDziurami } from './bryla.ts';
import { naroza } from './otwory.ts';
import { rogiBryly, wSwiat } from './przestrzen.ts';
import { napisyPowierzchni } from './rozmieszczenie.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const NA_PODPISY_I_PODPORY: Record<Powierzchnia['praca'], Record<'duzy' | 'waski', Marginesy>> = {
  tarcza: { duzy: { lewo: 84, prawo: 44, gora: 84, dol: 124 }, waski: { lewo: 40, prawo: 16, gora: 50, dol: 102 } },
  plyta: { duzy: { lewo: 84, prawo: 60, gora: 84, dol: 84 }, waski: { lewo: 40, prawo: 20, gora: 52, dol: 48 } },
};

const PUSTA_KARTKA: readonly Punkt[] = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 3.5 }, { x: 0, y: 3.5 }];

export function ogladanaPowierzchnia(p: Powierzchnia, waski: boolean): OgladaneRownolegle {
  const petle = [p.obrys.length > 2 ? p.obrys : PUSTA_KARTKA, ...p.otwory.map(naroza)];
  const punkty = petle.flat().map((q) => wSwiat(p.praca, q));

  return rownolegle({
    punkty: rogiBryly(p), czesci: trojkatyZDziurami(petle).map(([a, b, c]): Czesc => [wymagane(punkty[a], 'punkt wykresu'), wymagane(punkty[b], 'punkt wykresu'), wymagane(punkty[c], 'punkt wykresu')]),
    marginesy: NA_PODPISY_I_PODPORY[p.praca][waski ? 'waski' : 'duzy'], znacznik: { maly: waski, nadDolemRysunku: 0, napisy: (k) => napisyPowierzchni(p, k, waski) }, naciagniecie: waski ? 10 : 20, najwiecejPxNaMetr: 260, najmniejszyWycinek: 0.6,
  });
}

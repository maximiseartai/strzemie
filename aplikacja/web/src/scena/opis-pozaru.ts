/** Dymek nad belką, gdy kolory pokazują temperaturę: ile stopni ma to miejsce i ile wytrzymałości w nim zostało. */
import { przebiegTemperatury, type AnalizaPozarowa, type Model } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { poczatkowaMinuta, useSuwak, wChwili } from '../pozar/stan.ts';
import { POLOZENIE, type Opis } from './opis.ts';
import type { Wskazanie } from './wskazanie.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const zostalo = (reszta: number): string => `Zostało ${zJednostka(reszta * 100, 'procent')} wytrzymałości.`;

export function opiszWPozarze(w: Exclude<Wskazanie, { rodzaj: 'element' }>, model: Model, pozar: AnalizaPozarowa): Opis {
  const minuta = useSuwak.getState().minuta ?? poczatkowaMinuta(model.projekt, pozar);
  const opis = (co: string, T: number, zdanie: string): Opis => ({ tytul: `${co} ${zJednostka(T, 'temperatura')}`, zdanie, znacznik: T });
  const { zbrojenie } = model.projekt;
  switch (w.rodzaj) {
    case 'pret': {
      const { polozenie, srednica } = wymagane(zbrojenie.prety[w.grupa], 'pręt');
      const p = wymagane(pozar.prety[w.grupa]?.[w.nr], 'pręt');
      return opis(`${POLOZENIE[polozenie]} ⌀${srednica},`, wChwili(p.T, minuta), zostalo(wChwili(p.reszta, minuta)));
    }
    case 'strzemie': {
      // Strzemię zawodzi tam, gdzie jest najgorętsze.
      const ramiona = pozar.strzemiona[w.strefa]?.ramiona ?? [];
      const T = Math.max(...ramiona.map((r) => wChwili(r.T, minuta)));
      return opis(`Strzemię ⌀${wymagane(zbrojenie.strzemiona[w.strefa], 'strefa strzemion').srednica},`, T, zostalo(Math.min(...ramiona.map((r) => wChwili(r.reszta, minuta)))));
    }
    case 'beton': {
      const T = wChwili(przebiegTemperatury(pozar.pole, w.z, w.y), minuta);
      return opis('Beton', T, T > 500 ? 'Stracił już dużą część wytrzymałości.' : T > 200 ? 'Stracił niewielką część wytrzymałości.' : 'Prawie nie osłabł.');
    }
    default:
      return w satisfies never;
  }
}

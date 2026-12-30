/**
 * Strop hali z przykładu prowadzącego z Wrocławia (research/22c, 3.1): 13,5 × 20,25 m, dwa podciągi, żebra co 2,25 m, magazyn 6 kN/m².
 * Wymiary przekrojów są ze źródła. Pręty dobrał program, bo w źródle zmieniają się z przęsła na przęsło.
 *
 * Rozpiętości są w osiach. W źródle płyta ma przęsła w świetle, 2,1 m zamiast 2,25 m, dlatego oddaje żebru 8,26 i 15,89 kN/m, a tutaj
 * 8,5 i 16,5. Z pasma wychodzi w obu to samo, 7,5 i 13,5.
 */
import type { Projekt } from '@strzemie/silnik';
import { zalozeniaDomyslne, type Rzut } from './rozstawienie.ts';
import type { Element, Teczka } from './schemat.ts';
import { teczkaZRzutu } from './zbuduj.ts';

const RZUT: Rzut = { dlugosc: 20.25, szerokosc: 13.5, brzeg: 'sciany', podciagi: 'szerokosc', osiePodciagow: [6.625, 13.625], osieSlupow: [6.75], osieZeber: [2.25, 4.5, 6.75, 9, 11.25] };

type Prety = Projekt['zbrojenie']['prety'];
const naCalej = (liczba: number, srednica: number, L: number): Prety => (['dol', 'gora'] as const).map((polozenie) => ({ id: `${polozenie}-1`, polozenie, warstwa: 1, liczba, srednica, odX: 0, doX: L }));
const wPolce = (liczba: number, odX: number, doX: number): Prety[number] => ({ id: 'gora-2', polozenie: 'gora', zasieg: 'polka', warstwa: 1, liczba, srednica: 12, odX, doX });

/** Przekrój i pręty z przykładu. Reszta belki jest z rzutu. */
function wymiary(e: Element): Element {
  switch (e.id) {
    case 'plyta': return e.rodzaj !== 'plyta' ? e : { ...e, plyta: { ...e.plyta, grubosc: 100, zbrojenie: { ...e.plyta.zbrojenie, prety: e.plyta.zbrojenie.prety.map((g) => ({ ...g, srednica: 8, rozstaw: 190 })) } } };
    case 'zebro': return e.rodzaj !== 'belka' ? e : {
      ...e, projekt: {
        ...e.projekt, przekroj: { ksztalt: 'teowy', bw: 250, h: 500, bf: 1050, hf: 100, polka: 'gora' },
        zbrojenie: { ...e.projekt.zbrojenie, prety: [...naCalej(3, 20, RZUT.dlugosc), wPolce(4, 3.15, 17.1)] },
      },
    };
    case 'podciag': return e.rodzaj !== 'belka' ? e : {
      ...e, projekt: {
        ...e.projekt, przekroj: { ksztalt: 'teowy', bw: 350, h: 650, bf: 1000, hf: 100, polka: 'gora' },
        zbrojenie: {
          ...e.projekt.zbrojenie, prety: [...naCalej(5, 25, RZUT.szerokosc), wPolce(6, 2.5, 11)],
          strzemiona: [{ id: 's-1', odX: 0, doX: RZUT.szerokosc, srednica: 10, ramiona: 2, rozstaw: 150 }], polki: { srednica: 8, rozstaw: 170, zamkniete: false },
        },
      },
    };
    case 'slup': return e.rodzaj !== 'slup' ? e : { ...e, slup: { ...e.slup, przekroj: { ksztalt: 'prostokat', b: 350, h: 350 } } };
    case 'stopa': return e.rodzaj !== 'stopa' ? e : { ...e, stopa: { ...e.stopa, B: 2, L: 2, wysokosc: 0.5 } };
    default: return e;
  }
}

export function stropHali(): Teczka {
  const t = teczkaZRzutu(RZUT, { ...zalozeniaDomyslne(), g: 0.84, q: 6, dzialanie: 'E', beton: 'C25/30' });
  return { ...t, nazwa: 'Strop hali', elementy: t.elementy.map(wymiary) };
}

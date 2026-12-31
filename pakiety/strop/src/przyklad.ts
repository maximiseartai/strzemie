/**
 * Strop hali z przykładu prowadzącego z Wrocławia (research/22c, 3.1): 13,5 × 20,25 m, dwa podciągi, żebra co 2,25 m, magazyn 6 kN/m².
 * Wymiary przekrojów są ze źródła. Pręty i stopę dobrał program, bo w źródle pręty zmieniają się z przęsła na przęsło, a stopy tam nie ma.
 *
 * Rozpiętości są w osiach. W źródle płyta ma przęsła w świetle, 2,1 m zamiast 2,25 m, dlatego oddaje żebru 8,26 i 15,89 kN/m, a tutaj
 * 8,5 i 16,5. Z pasma wychodzi w obu to samo, 7,5 i 13,5.
 */
import type { Projekt, ZbrojenieSlupa } from '@strzemie/silnik';
import { jednaLiczba } from './podloga.ts';
import { zalozeniaDomyslne, type Rzut } from './rozstawienie.ts';
import type { Element, Teczka } from './schemat.ts';
import { teczkaZRzutu } from './zbuduj.ts';

const RZUT: Rzut = { dlugosc: 20.25, szerokosc: 13.5, brzeg: 'sciany', podciagi: 'szerokosc', osiePodciagow: [6.625, 13.625], osieSlupow: [6.75], osieZeber: [2.25, 4.5, 6.75, 9, 11.25] };

type Prety = Projekt['zbrojenie']['prety'];
const naCalej = (liczba: number, srednica: number, L: number): Prety => (['dol', 'gora'] as const).map((polozenie) => ({ id: `${polozenie}-1`, polozenie, warstwa: 1, liczba, srednica, odX: 0, doX: L }));
const wPolce = (liczba: number, odX: number, doX: number): Prety[number] => ({ id: 'gora-2', polozenie: 'gora', zasieg: 'polka', warstwa: 1, liczba, srednica: 12, odX, doX });

/** Pod żebrami gęściej, bo żebro dochodzi z boku i strzemiona podnoszą całą jego reakcję, 9.2.5. Nad słupem żebro oddaje ją wprost jemu. */
const PRZY_ZEBRACH = [2.25, 4.5, 9, 11.25].map((x) => [x - 0.25, x + 0.25] as const);
const STRZEMIONA_PODCIAGU: Projekt['zbrojenie']['strzemiona'] = [0, ...PRZY_ZEBRACH.flat()].map((odX, i, granice) => {
  const doX = granice[i + 1] ?? RZUT.szerokosc;
  return i % 2 === 0 ? { id: `s-${i + 1}`, odX, doX, srednica: 10, ramiona: 2, rozstaw: 150 } : { id: `zebro-${i + 1}`, odX, doX, srednica: 12, ramiona: 2, rozstaw: 70 };
});
const wRogach = { liczba: 2, srednica: 16 };
const bezPosrednich = { liczba: 0, srednica: 16 };
const PRETY_SLUPA: ZbrojenieSlupa = {
  otulina: 30, odchylkaOtuliny: 10, prety: { uklad: 'boki', dol: wRogach, gora: wRogach, przod: bezPosrednich, tyl: bezPosrednich }, strzemiona: { srednica: 8, rozstaw: 320, rozstawPrzyKoncach: 190, spinki: false },
};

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
          strzemiona: STRZEMIONA_PODCIAGU, polki: { srednica: 8, rozstaw: 170, zamkniete: false },
        },
      },
    };
    case 'slup': return e.rodzaj !== 'slup' ? e : { ...e, slup: { ...e.slup, przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, zbrojenie: PRETY_SLUPA } };
    case 'stopa': return e.rodzaj !== 'stopa' ? e : { ...e, stopa: { ...e.stopa, B: 2.4, L: 2.4, wysokosc: 0.5, zbrojenie: { otulina: 50, dolem: 'B', L: { liczba: 15, srednica: 12 }, B: { liczba: 15, srednica: 12 } } } };
    default: return e;
  }
}

export function stropHali(): Teczka {
  const t = teczkaZRzutu(RZUT, { ...zalozeniaDomyslne(), warstwy: jednaLiczba(0.84), q: 6, dzialanie: 'E', beton: 'C25/30' });
  return { ...t, nazwa: 'Strop hali', elementy: t.elementy.map(wymiary) };
}

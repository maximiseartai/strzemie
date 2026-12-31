import { describe, expect, it } from 'vitest';

import type { ParametrKrajowy, ParametryPominiete } from '@strzemie/silnik';

import { porownajPomiary, type Pomiar } from '../../silnik/testy/parametry-krajowe-pomoc.ts';
import { cisnienieSzczytowe, predkoscPodstawowa } from '../src/cisnienie.ts';
import { obciazenieGruntu } from '../src/index.ts';
import { PARAMETRY_SNIEGU, PARAMETRY_WIATRU, POMINIETE_SNIEGU, POMINIETE_WIATRU, WYSOKOSCI_POMIARU } from '../src/parametry-krajowe.ts';
import { wspolczynnikTermiczny, zaspa } from '../src/snieg.ts';

import { snieg, wiatr, wynikKroku } from './pomoc.ts';

const TERENY = ['0', 'I', 'II', 'III', 'IV'] as const;

const naGruncie = (strefa: 1 | 2 | 3 | 4 | 5): Pomiar => () => ({ hala: WYSOKOSCI_POMIARU.map((A) => obciazenieGruntu(strefa, A)) });

const POMIARY_SNIEGU: Readonly<Record<keyof typeof PARAMETRY_SNIEGU, Pomiar>> = {
  strefa1: naGruncie(1), strefa2: naGruncie(2), strefa3: naGruncie(3), strefa4: naGruncie(4), strefa5: naGruncie(5),
  ekspozycja: () => ({ hala: (['wystawiony', 'normalny', 'osloniety'] as const).map((teren) => wynikKroku(snieg({ snieg: { teren } }), 'C_e')) }),
  cieploPrzezDach: () => ({ hala: wspolczynnikTermiczny(0.9, { U: 3, temperatura: 18 }) }),
  polowaNaPolaci: () => {
    const [rowny, lewaPolowa] = snieg().schematy.map(({ pasma }) => pasma[0]?.q1 ?? Number.NaN);

    return { hala: (lewaPolowa ?? Number.NaN) / (rowny ?? Number.NaN) };
  },
  zaspaWspolczynnik: () => ({ hala: [zaspa(0.1, 0.9, 0)?.mi2 ?? Number.NaN, zaspa(9, 0.9, 0)?.mi2 ?? Number.NaN] }),
  zaspaDlugosc: () => ({ hala: [zaspa(1, 0.9, 0)?.ls ?? Number.NaN, zaspa(9, 0.9, 0)?.ls ?? Number.NaN] }),
};

const predkosc = (strefa: 1 | 2 | 3): Pomiar => () => ({ hala: WYSOKOSCI_POMIARU.map((A) => predkoscPodstawowa(strefa, A).vb0) });

const naWysokosci = (z: number, symbol: string) => TERENY.map((teren) => {
  const slad: Parameters<typeof cisnienieSzczytowe>[3] = [];

  cisnienieSzczytowe({ strefa: 1, teren, cisnienie: symbol.startsWith('c_e') ? 'tablica' : 'wzor' }, 100, z, slad);

  return slad.find((k) => k.symbol === symbol)?.wynik ?? Number.NaN;
});

const zeWzoru = wiatr({ wiatr: { cisnienie: 'wzor' } });

const POMIARY_WIATRU: Readonly<Record<keyof typeof PARAMETRY_WIATRU, Pomiar>> = {
  predkoscStrefa1: predkosc(1), predkoscStrefa2: predkosc(2), predkoscStrefa3: predkosc(3),
  poraRoku: () => ({ hala: wynikKroku(zeWzoru, 'v_b') / wynikKroku(zeWzoru, 'v_{b,0}') }),
  rzezbaTerenu: () => ({ hala: wynikKroku(zeWzoru, 'v_m(z_e)') / wynikKroku(zeWzoru, 'v_b') / wynikKroku(zeWzoru, 'c_r(z_e)') }),
  chropowatosc: () => ({ hala: naWysokosci(20, 'c_r(z_e)') }),
  turbulencja: () => ({ hala: naWysokosci(20, 'I_v(z_e)').map((Iv, i) => Iv * Math.log(20 / ([0.003, 0.01, 0.05, 0.3, 1][i] ?? Number.NaN))).reduce((a, b) => a + b, 0) / TERENY.length }),
  gestosc: () => ({ hala: WYSOKOSCI_POMIARU.map((A) => predkoscPodstawowa(3, A).gestosc) }),
  ekspozycja: () => ({ hala: naWysokosci(20, 'c_e(z_e)') }),
  sciany: () => {
    const kwadratowa = wiatr({ hala: { rozpietosc: 10, dlugosc: 60, okap: 10, dach: { rodzaj: 'plaski' }, odSzczytu: 0 } });

    return { hala: ['A', 'B', 'C', 'D', 'E'].map((pole) => wynikKroku(kwadratowa, `c_{pe,${pole}}`)) };
  },
};

const NORMY = [
  {
    norma: 'PN-EN 1991-1-3', liczone: PARAMETRY_SNIEGU, pominiete: POMINIETE_SNIEGU, pomiary: POMIARY_SNIEGU,
    lista: '1.1(2) 1.1(3) 1.1(4) 2(3) 2(4) 3.3(1) 3.3(3) 4.1(1) 4.2(1) 4.3(1) 5.2(2) 5.2(5) 5.2(6) 5.2(7) 5.2(8) 5.3.3(4) 5.3.4(3) 5.3.4(4) 5.3.5(1) 5.3.5(3) 5.3.6(1) 5.3.6(3) 6.2(2) 6.3(1) 6.3(2) A(1)',
  },
  {
    norma: 'PN-EN 1991-1-4', liczone: PARAMETRY_WIATRU, pominiete: POMINIETE_WIATRU, pomiary: POMIARY_WIATRU,
    lista: '1.1(11) 1.5(2) 4.1(1) 4.2(1)P 4.2(2)P 4.3.1(1) 4.3.2(1) 4.3.2(2) 4.3.3(1) 4.3.4(1) 4.3.5(1) 4.4(1) 4.5(1) 5.3(5) 6.1(1) 6.3.1(1) 6.3.2(1) 7.1.2(2) 7.1.3(1) 7.2.1(1) 7.2.2(1) 7.2.2(2) 7.2.8(1) 7.2.9(2) 7.2.10(3) 7.4.1(1) 7.4.3(2) 7.6(1) 7.7(1) 7.8(1) 7.10(1) 7.11(1) 7.13(1) 7.13(2) 8.1(1) 8.1(4) 8.1(5) 8.2(1) 8.3(1) 8.3.1(2) 8.3.2(1) 8.3.3(1) 8.3.4(1) 8.4.2(1) A.2(1) E.1.3.3(1) E.1.5.1(1) E.1.5.1(3) E.1.5.2.6(1) E.1.5.3(2) E.1.5.3(4) E.1.5.3(6) E.3(2)',
  },
] as const;

const wszystkie = (liczone: Readonly<Record<string, ParametrKrajowy>>, pominiete: readonly ParametryPominiete[]): ParametrKrajowy[] => [...Object.values(liczone), ...pominiete.flatMap(({ parametry }) => parametry)];

describe.each(NORMY)('parametry krajowe $norma', ({ liczone, pominiete, pomiary, lista }) => {
  it('tabela ma każdy punkt, w którym norma pozwala krajowi wybrać, i żadnego innego', () => {
    expect([...new Set(wszystkie(liczone, pominiete).map(({ punkt }) => punkt))].toSorted()).toEqual(lista.split(' ').toSorted());
  });

  it.each(Object.entries(pomiary))('program liczy z polską wartością: %s', (id, pomiar) => {
    const parametr = Object.entries<ParametrKrajowy>(liczone).find(([klucz]) => klucz === id)?.[1];

    porownajPomiary(pomiar, parametr?.polska ?? Number.NaN);
  });
});

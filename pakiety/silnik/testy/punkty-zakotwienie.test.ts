import { describe, expect, it } from 'vitest';

import { betonKlasy, stalGatunku, type KlasaBetonu } from '../src/index.ts';
import { dlugoscZakotwienia, przyczepnoscPreta, type WarunkiZakotwienia } from '../src/sgn/zakotwienie.ts';

const GAMMA_C = 1.4;

const F_YD = 500 / 1.15;

const FCTK_005 = { 'C25/30': 1.8, 'C60/75': 3.1, 'C70/85': 3.2 } as const satisfies Partial<Record<KlasaBetonu, number>>;

const DOKLADNOSC_TABLICY_3_1 = 0.02;

function zakotwienie(klasa: keyof typeof FCTK_005, srednica: number, warunki: WarunkiZakotwienia) {
  return dlugoscZakotwienia({ beton: betonKlasy(klasa), stal: stalGatunku('B500SP'), projekt: { parametry: { alfaCT: 1, gammaC: GAMMA_C, gammaS: 1.15 } } }, srednica, warunki);
}

const zgodne = (wynik: number, wzorzec: number): void => expect(Math.abs(wynik / wzorzec - 1), `${wynik} zamiast ${wzorzec}`).toBeLessThan(DOKLADNOSC_TABLICY_3_1);

describe('przyczepność, 8.4.2(2)', () => {
  it.each([
    ['dobre warunki', 'C25/30', 16, 'dobra', 2.25 * (1.8 / GAMMA_C)],
    ['złe warunki to 70%', 'C25/30', 16, 'zla', 0.7 * 2.25 * (1.8 / GAMMA_C)],
    ['φ32 jeszcze bez zmniejszenia', 'C25/30', 32, 'dobra', 2.25 * (1.8 / GAMMA_C)],
    ['φ40 zmniejszone do (132 − 40)/100', 'C25/30', 40, 'dobra', 0.92 * 2.25 * (1.8 / GAMMA_C)],
    ['C60/75 w całości', 'C60/75', 16, 'dobra', 2.25 * (3.1 / GAMMA_C)],
    ['C70/85 tyle co C60/75', 'C70/85', 16, 'dobra', 2.25 * (3.1 / GAMMA_C)],
  ] as const)('%s', (_, klasa, srednica, przyczepnosc, fbd) => zgodne(zakotwienie(klasa, srednica, { przyczepnosc }).fbd, fbd));

  it('mocniejszy beton niż C60/75 nie skraca zakotwienia ani o milimetr', () => {
    expect(zakotwienie('C70/85', 20, { przyczepnosc: 'dobra' }).lbd).toBe(zakotwienie('C60/75', 20, { przyczepnosc: 'dobra' }).lbd);
  });

  it.each([
    [250, 245, 'dobra'], [251, 250, 'dobra'], [251, 250.5, 'zla'], [600, 250, 'dobra'], [600, 251, 'zla'], [601, 301, 'dobra'], [601, 302, 'zla'], [900, 600, 'dobra'], [900, 601, 'zla'],
  ] as const)('rys. 8.2: belka o wysokości %f mm, pręt %f mm nad spodem, warunki: %s', (h, y, warunki) => {
    expect(przyczepnoscPreta(h, y)).toBe(warunki);
  });
});

describe('podstawowa długość zakotwienia, 8.4.3(2)', () => {
  const f_bd = 2.25 * (1.8 / GAMMA_C);

  it.each([['pręt w pełni wykorzystany', undefined, F_YD], ['naprężenie 200 MPa', 200, 200]] as const)('φ20, %s', (_, sigmaSd, sigma) => {
    zgodne(zakotwienie('C25/30', 20, { przyczepnosc: 'dobra', ...(sigmaSd !== undefined && { sigmaSd }) }).lbrqd, (20 / 4) * (sigma / f_bd));
  });
});

describe('obliczeniowa długość zakotwienia, 8.4.4(1) i tablica 8.2', () => {
  const FI = 20;

  it.each([
    ['otulina równa średnicy nie pomaga', FI, false, 1],
    ['otulina cieńsza niż średnica nie wydłuża', 0.5 * FI, false, 1],
    ['dwie średnice', 2 * FI, false, 0.85],
    ['trzy średnice dają najmniejsze 0,7', 3 * FI, false, 0.7],
    ['grubsza otulina już nie pomaga', 10 * FI, false, 0.7],
    ['pręt zagięty: przy c_d = 3φ zagięcie jeszcze nie pomaga', 3 * FI, true, 1],
    ['pręt zagięty: tuż powyżej 3φ zagięcie daje 0,7', 3 * FI + 1e-6, true, 0.7],
    ['pręt zagięty: przy c_d = 4φ mnożą się 0,7 i 0,85', 4 * FI, true, 0.7 * 0.85],
  ] as const)('%s', (_, cd, zagiety, alfa) => {
    const { lbd, lbrqd } = zakotwienie('C25/30', FI, { przyczepnosc: 'dobra', cd, zagiety });

    expect(lbd / lbrqd).toBeCloseTo(alfa, 6);
  });

  it.each([
    ['cienki pręt: 100 mm', 6, 100],
    ['gruby pręt: 10φ', 25, 250],
  ] as const)('prawie nieobciążony pręt i tak ma najmniejszą długość, %s', (_, srednica, najmniej) => {
    expect(zakotwienie('C25/30', srednica, { przyczepnosc: 'dobra', sigmaSd: 1 }).lbd).toBe(najmniej);
  });
});

describe('długość zakładu, 8.7.3(1) i tablica 8.3', () => {
  it.each([[0.2, 1], [0.25, 1], [0.29, 1.075], [0.33, 1.15], [0.415, 1.275], [0.5, 1.4], [0.51, 1.5], [1, 1.5]])('przy udziale %f współczynnik α_6 to %f', (udzialZakladu, alfa6) => {
    const { l0, lbrqd } = zakotwienie('C25/30', 20, { przyczepnosc: 'dobra', udzialZakladu });

    expect(l0 / lbrqd).toBeCloseTo(alfa6, 6);
  });

  it.each([['200 mm', 12, 200], ['15φ', 20, 300]] as const)('najmniejsza długość: %s', (_, srednica, najmniej) => {
    expect(zakotwienie('C25/30', srednica, { przyczepnosc: 'dobra', sigmaSd: 1 }).l0).toBe(najmniej);
  });

  it('bez podanego udziału liczy się najgorszy: wszystkie pręty w jednym miejscu', () => {
    const { l0, lbrqd } = zakotwienie('C25/30', 20, { przyczepnosc: 'dobra' });

    expect(l0 / lbrqd).toBeCloseTo(1.5, 6);
  });
});

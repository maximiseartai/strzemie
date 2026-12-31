import { describe, expect, it } from 'vitest';

import { policzSlup, type DaneSlupa, type Sprawdzenie } from '../src/index.ts';

import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const F_YD = 500 / 1.15;

const pole = (liczba: number, fi: number): number => (liczba * Math.PI * fi ** 2) / 4;

function warunek(id: string, zmiany: Partial<DaneSlupa>, N = 500): Sprawdzenie {
  const dane = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, prety: zbrojenie(boki(2, 16), 35), zestawy: [zestaw(N, [10, 10])], reszta: zmiany });

  return policzSlup(dane).sprawdzenia.find((s) => s.id === id)!;
}

const zStrzemionami = (prety: DaneSlupa['zbrojenie']['prety'], strzemiona: Partial<DaneSlupa['zbrojenie']['strzemiona']>): Partial<DaneSlupa> => {
  const z = zbrojenie(prety, 35);

  return { zbrojenie: { ...z, strzemiona: { ...z.strzemiona, ...strzemiona } } };
};

const prostokat = (b: number, h: number): Partial<DaneSlupa> => ({ przekroj: { ksztalt: 'prostokat', b, h } });

describe('słup czy ściana, 9.5.1(1)', () => {
  it.each([[250, 1000, 'spelnione'], [250, 1001, 'przekroczone'], [1001, 250, 'przekroczone']] as const)('%i × %i mm: %s', (b, h, status) => {
    expect(warunek('slupCzySciana', prostokat(b, h)).status).toBe(status);
  });
});

describe('pręty podłużne', () => {
  it('najmniejsze pole, 9.5.2(2): przy małej sile 0,2% przekroju, a przy dużej jedna dziesiąta siły', () => {
    expect(warunek('zbrojenieMinimalneSlupa', {}, 100).granica).toBeCloseTo((0.002 * 300 * 300) / 100, 9);
    expect(warunek('zbrojenieMinimalneSlupa', {}, 1500).granica).toBeCloseTo((0.1 * 1500e3) / F_YD / 100, 9);
  });

  it('obie granice spotykają się przy N = 0,02·A_c·f_yd, 9.5.2(2)', () => {
    const N = (0.02 * 300 * 300 * F_YD) / 1e3;

    expect(warunek('zbrojenieMinimalneSlupa', {}, N).granica).toBeCloseTo(1.8, 9);
    expect(warunek('zbrojenieMinimalneSlupa', {}, 1.1 * N).granica).toBeCloseTo(1.98, 9);
  });

  it('największe pole to 4% przekroju, 9.5.2(3)', () => {
    const w = warunek('zbrojenieMaksymalneSlupa', { zbrojenie: zbrojenie(boki(3, 32), 35) });

    expect(w.granica).toBeCloseTo(36, 9);
    expect(w.wartosc).toBeCloseTo(pole(6, 32) / 100, 9);
    expect(w.status).toBe('przekroczone');
  });

  it.each([[5.5, 'przekroczone'], [6, 'spelnione'], [8, 'spelnione']] as const)('pręt %f mm: %s, bo załącznik krajowy zmienia zalecane 8 mm na 6 mm, 9.5.2(1)', (fi, status) => {
    const w = warunek('srednicaPretowSlupa', { zbrojenie: zbrojenie(boki(2, fi), 35) });

    expect(w.granica).toBe(6);
    expect(w.status).toBe(status);
    expect(w.punkt).toContain('9.5.2(1), NA.2.7');
    expect(w.opis).toContain('załącznik krajowy (NA.2.7 w Ap3:2018)');
  });

  it.each([[3, 'przekroczone'], [4, 'spelnione']] as const)('okrągły słup z %i prętami: %s, 9.5.2(4)', (liczba, status) => {
    expect(warunek('liczbaPretowSlupa', { przekroj: { ksztalt: 'kolo', srednica: 300 }, zbrojenie: zbrojenie({ uklad: 'okrag', liczba, srednica: 16 }, 35) }).status).toBe(status);
  });
});

describe('strzemiona', () => {
  it.each([
    ['pod cienkie pręty wystarcza 6 mm', 16, 6],
    ['φ24 to granica: ćwierć średnicy daje dokładnie 6 mm', 24, 6],
    ['φ32 potrzebuje 8 mm', 32, 8],
  ])('najcieńsze strzemię, 9.5.3(1): %s', (_, fi, granica) => {
    expect(warunek('srednicaStrzemionSlupa', zStrzemionami(boki(2, fi), {})).granica).toBe(granica);
  });

  it.each([
    ['20 najcieńszych średnic', 12, 300, 240],
    ['mniejszy bok', 20, 300, 300],
    ['400 mm', 25, 600, 400],
  ])('rozstaw 9.5.3(3), decyduje: %s, a przy końcach 0,6 tego, 9.5.3(4)', (_, fi, bok, rozstaw) => {
    const dane = { ...prostokat(bok, bok), ...zStrzemionami(boki(2, fi), {}) };

    expect(warunek('rozstawStrzemionSlupa', dane).granica).toBe(rozstaw);
    expect(warunek('rozstawPrzyKoncachSlupa', dane).granica).toBeCloseTo(0.6 * rozstaw, 9);
  });

  it('zagęszczenie sięga na długość większego boku słupa, 9.5.3(4)', () => {
    expect(warunek('odcinekZageszczenia', prostokat(300, 500)).granica).toBe(500);
  });

  it.each([[true, 'spelnione'], [false, 'przekroczone']] as const)('pręt w środku boku 600 mm leży dalej niż 150 mm od naroża, spinki: %s, 9.5.3(6)', (spinki, status) => {
    expect(warunek('pretyTrzymane', { ...prostokat(600, 600), ...zStrzemionami(boki(3, 20), { spinki }) }).status).toBe(status);
  });
});

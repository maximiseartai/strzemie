import { describe, expect, it } from 'vitest';

import { policzSlup, type DaneSlupa } from '../src/index.ts';

import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const [B, H, L0] = [300, 400, 6];

const [F_CK, F_CD, F_YD, E_S] = [30, 30 / 1.4, 500 / 1.15, 200_000];

const E_CM = 33_000;

const AC = B * H;

const AS = 4 * ((Math.PI * 20 ** 2) / 4);

const OTULINA = 30;

const OD_SRODKA_DO_PRETOW = H / 2 - (OTULINA + 8 + 10);

const [LAMBDA, OMEGA] = [(L0 * 1e3) / (H / Math.sqrt(12)), (AS * F_YD) / (AC * F_CD)];

const UDZIAL_DLUGOTRWALY = 0.6;

const DOKLADNOSC_TABLICY_3_1 = 0.02;

function kierunek(N: number, momenty: readonly [number, number], zmiany: Partial<DaneSlupa['opcje']> = {}, stezony = true) {
  const w = policzSlup(slup({
    przekroj: { ksztalt: 'prostokat', b: B, h: H }, prety: zbrojenie(boki(2, 20), OTULINA), l: 6, l0: L0, stezony, zestawy: [zestaw(N, momenty)],
    opcje: { imperfekcja: 'uproszczona', udzialDlugotrwaly: UDZIAL_DLUGOTRWALY, ...zmiany },
  }));

  return { ...w.zestawy[0]!.kierunki.pion, fi: w.pelzanie };
}

const wzgledna = (N: number): number => (N * 1e3) / (AC * F_CD);

const E_I = (L0 * 1e3) / 400;

describe('smukłość i pełzanie', () => {
  const { smuklosc, fi } = kierunek(1200, [60, 60]);

  it('promień bezwładności prostokąta to h/√12, a smukłość l₀/i, 5.8.3.2(1)', () => {
    expect(smuklosc.i).toBeCloseTo(H / Math.sqrt(12), 9);
    expect(smuklosc.lambda).toBeCloseTo(LAMBDA, 9);
  });

  it('beton pełza tylko od stałej części momentu, 5.8.4(2)', () => {
    expect(smuklosc.fiEf).toBeCloseTo(UDZIAL_DLUGOTRWALY * fi, 9);
  });

  it('smukłość graniczna ze wzoru (5.13N), z imperfekcją w obu momentach', () => {
    const [A, BB, C] = [1 / (1 + 0.2 * UDZIAL_DLUGOTRWALY * fi), Math.sqrt(1 + 2 * OMEGA), 1.7 - 1];

    expect(smuklosc.granica).toBeCloseTo((20 * A * BB * C) / Math.sqrt(wzgledna(1200)), 6);
  });
});

describe('nominalna krzywizna', () => {
  it.each([
    ['mała siła: K_r obcięte do 1', 600],
    ['siła równa n_bal = 0,4: dokładnie granica', (0.4 * AC * F_CD) / 1e3],
    ['duża siła: krzywizna maleje', 1800],
  ])('poprawka na siłę, 5.8.8.3(3), %s', (_, N) => {
    const nu = 1 + OMEGA;

    expect(kierunek(N, [60, 60], { metoda: 'krzywizna' }).krzywizna.Kr).toBeCloseTo(Math.min(1, (nu - wzgledna(N)) / (nu - 0.4)), 9);
  });

  it('poprawka na pełzanie, 5.8.8.3(4), nigdy nie jest mniejsza niż 1', () => {
    const { krzywizna, fi } = kierunek(1200, [60, 60], { metoda: 'krzywizna' });

    const beta = 0.35 + F_CK / 200 - LAMBDA / 150;

    expect(krzywizna.Kfi).toBeCloseTo(Math.max(1, 1 + beta * UDZIAL_DLUGOTRWALY * fi), 9);
  });

  it('krzywizna 5.8.8.3(1) z wysokością użyteczną z rozkładu wszystkich prętów, a mimośród 5.8.8.2(3) przy stałym momencie dzieli się przez 8', () => {
    const { krzywizna: { Kr, Kfi, d, krzywizna, e2, c } } = kierunek(1200, [200, 200], { metoda: 'krzywizna', imperfekcja: 'uklad' });

    expect(d).toBeCloseTo(H / 2 + OD_SRODKA_DO_PRETOW, 9);
    expect(krzywizna).toBeCloseTo((Kr * Kfi * (F_YD / E_S)) / (0.45 * d), 12);
    expect(c).toBe(8);
    expect(e2).toBeCloseTo((krzywizna * (L0 * 1e3) ** 2) / 8, 6);
  });

  it('moment, który zmienia stronę na wysokości słupa, dzieli się przez zwykłe 10, 5.8.8.2(3)', () => {
    const { krzywizna: { krzywizna, e2 } } = kierunek(1200, [60, -20], { metoda: 'krzywizna' });

    expect(e2).toBeCloseTo((krzywizna * (L0 * 1e3) ** 2) / 10, 6);
  });
});

describe('moment obliczeniowy', () => {
  const N = 1200;

  const odImperfekcji = (N * E_I) / 1e3;

  it.each([
    ['ten sam znak: 0,6·M₀₂ + 0,4·M₀₁', [80, 40], 0.6 * (80 + odImperfekcji) + 0.4 * (40 + odImperfekcji)],
    ['przeciwne znaki: nie mniej niż 0,4·M₀₂', [80, -80], 0.4 * (80 + odImperfekcji)],
  ] as const)('zastępczy moment w środku, 5.8.8.2(2), %s', (_, momenty, M0e) => {
    expect(kierunek(N, momenty).zImperfekcja[0].M0e).toBeCloseTo(M0e, 6);
  });

  it('5.8.8.2(1): do pierwszego rzędu dochodzi N·e₂, a w słupie stężonym koniec i tak musi wytrzymać swój moment', () => {
    const { zImperfekcja: [strona], krzywizna: { e2 }, smuklosc: { smukly } } = kierunek(N, [80, 40], { metoda: 'krzywizna' });

    expect(smukly).toBe(true);
    expect(strona.M2).toBeCloseTo((N * e2) / 1e3, 6);
    expect(strona.MEd).toBeCloseTo(Math.max(80 + odImperfekcji, strona.M0e + strona.M2, 40 + odImperfekcji + 0.5 * strona.M2), 6);
  });

  it('w słupie przechyłowym drugi rząd dodaje się do większego momentu na końcu, a nie do zastępczego', () => {
    const { zImperfekcja: [strona] } = kierunek(N, [80, 40], { metoda: 'krzywizna' }, false);

    expect(strona.MEd).toBeCloseTo(80 + odImperfekcji + strona.M2, 6);
  });
});

describe('nominalna sztywność', () => {
  const N = 1200;

  const { sztywnosc, smuklosc, zImperfekcja: [strona], fi } = kierunek(N, [80, 40], { metoda: 'sztywnosc' });

  const [Ic, Is] = [(B * H ** 3) / 12, AS * OD_SRODKA_DO_PRETOW ** 2];

  const Kc = (Math.sqrt(F_CK / 20) * Math.min(0.2, (wzgledna(N) * LAMBDA) / 170)) / (1 + UDZIAL_DLUGOTRWALY * fi);

  it('współczynnik betonu, 5.8.7.2(2): k₂ rośnie z siłą i smukłością najwyżej do 0,2', () => {
    expect(sztywnosc.Kc).toBeCloseTo(Kc, 9);
    expect(kierunek(2600, [80, 40], { metoda: 'sztywnosc' }).sztywnosc.Kc * (1 + UDZIAL_DLUGOTRWALY * fi)).toBeCloseTo(Math.sqrt(F_CK / 20) * 0.2, 9);
  });

  it('sztywność betonu i prętów razem, 5.8.7.2(1)', () => {
    expect(Math.abs(sztywnosc.EI / ((Kc * (E_CM / 1.2) * Ic + E_S * Is) * 1e-9) - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
  });

  it('siła krytyczna Eulera i powiększenie momentu, 5.8.7.3(1), przy zastępczym stałym momencie c₀ = 8', () => {
    const NB = (Math.PI ** 2 * sztywnosc.EI) / L0 ** 2;

    expect(sztywnosc.NB).toBeCloseTo(NB, 6);
    expect(smuklosc.smukly).toBe(true);
    expect(strona.M2).toBeCloseTo((strona.M0e * (Math.PI ** 2 / 8)) / (NB / N - 1), 6);
  });

  it('siła nie mniejsza niż krytyczna to wyboczenie, a nie ujemny moment, 5.8.7.3(1)', () => {
    const smukly = policzSlup(slup({ przekroj: { ksztalt: 'prostokat', b: 200, h: 200 }, prety: zbrojenie(boki(2, 12), OTULINA), l: 12, l0: 12, zestawy: [zestaw(600, [10, 10])], opcje: { metoda: 'sztywnosc' } }));

    const { sztywnosc: s } = smukly.zestawy[0]!.kierunki.pion;

    expect(s.NB).toBeLessThan(600);
    expect(s.powiekszenie).toBe(Infinity);
    expect(smukly.zestawy[0]!.wytezenie).toBeGreaterThan(1);
  });
});

import { describe, expect, it } from 'vitest';

import { polaczeniePolki } from '../src/sgn/scinanie.ts';

import { liniowe, policz, swobodna } from './pomoc.ts';

const [BW, BF, HF, Z] = [300, 1100, 120, 450];

const F_CD = 25 / 1.4;

const F_CTD = 1.8 / 1.4;

const F_YD = 500 / 1.15;

const NI = 0.6 * (1 - 25 / 250);

const DOKLADNOSC_TABLICY_3_1 = 0.02;

const { model } = policz(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => {
  p.przekroj = { ksztalt: 'teowy', bw: BW, h: 500, bf: BF, hf: HF, polka: 'gora' };
  p.materialy.beton = 'C25/30';
}));

const silaPrzyNaprezeniu = (v: number): number => (v * Z * HF * BF) / ((BF - BW) / 2) / 1e3;

const polka = (v: number, rodzaj: 'sciskana' | 'rozciagana' = 'sciskana') =>
  polaczeniePolki(model, { VEd: silaPrzyNaprezeniu(v), z: Z, styk: { rodzaj, strona: 'gora', hf: HF, zaStykiem: (BF - BW) / 2, calosc: BF } })!;

const sinCosPrzy = (cot: number): number => cot / (1 + cot ** 2);

describe('ścinanie między środnikiem a półką', () => {
  it('naprężenie na styku to przyrost siły w jednym skrzydle przez jego grubość, 6.2.4(3)', () => {
    expect(polka(0.8).vEd).toBeCloseTo(0.8, 9);
  });

  it('próg bez zbrojenia, 6.2.4(6): do 0,4·f_ctd włącznie nic nie trzeba, a tuż powyżej trzeba na całą siłę', () => {
    const { prog } = polka(0.1);

    expect(Math.abs(prog / (0.4 * F_CTD) - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
    expect(polka(prog * (1 - 1e-9)).AsfNaS).toBe(0);
    expect(polka(prog * 1.0001).AsfNaS).toBeCloseTo((prog * HF) / (F_YD * 2), 3);
  });

  it.each([['ściskana', 'sciskana', 2], ['rozciągana', 'rozciagana', 1.25]] as const)('półka %s: najbardziej płaski krzyżulec i pręty z (6.21), 6.2.4(4)', (_, rodzaj, najwiekszyCot) => {
    const v = NI * F_CD * sinCosPrzy(najwiekszyCot);

    expect(polka(0.99 * v, rodzaj).AsfNaS).toBeCloseTo((0.99 * v * HF) / (F_YD * najwiekszyCot), 6);
  });

  it('gdy krzyżulce są za słabe na płaski kąt, stają bardziej stromo i prętów trzeba więcej, 6.2.4(4), wzór (6.22)', () => {
    const cot = 1.1;

    const v = NI * F_CD * sinCosPrzy(cot);

    expect(polka(v).AsfNaS).toBeCloseTo((v * HF) / (F_YD * cot), 6);
  });

  it('największe naprężenie, które krzyżulce przeniosą, jest przy 45°, 6.2.4(4), wzór (6.22)', () => {
    expect(polka(1).vRdmax).toBeCloseTo(NI * F_CD * 0.5, 9);
  });
});

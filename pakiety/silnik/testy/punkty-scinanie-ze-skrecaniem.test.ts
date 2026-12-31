import { describe, expect, it } from 'vitest';

import { analizuj, sladObliczen, type Obciazenie } from '../src/index.ts';

import { liniowe, swobodna } from './pomoc.ts';

const [B, H, L, COT] = [300, 500, 6, 1.5];

const [F_CD, F_CTD, F_YD, GAMMA_G] = [30 / 1.4, 2 / 1.4, 500 / 1.15, 1.35];

const OS_LICO_M = 0.25 / 2;

const D_M = (H - 30 - 8 - 10) / 1000;

const NI = 0.6 * (1 - 30 / 250);

const TEF = 2 * (30 + 8 + 10);

const AK = (B - TEF) * (H - TEF);

const RAMIE_FI8_MM2 = (Math.PI * 8 ** 2) / 4;

const DOKLADNOSC_TABLICY_3_1 = 0.02;

const T_RD_MAX = (2 * NI * F_CD * AK * TEF * COT) / (1 + COT ** 2) / 1e6;

const T_RD_C = (2 * AK * TEF * F_CTD) / 1e6;

const T_RD_SW = (2 * AK * (RAMIE_FI8_MM2 / 150) * F_YD * COT) / 1e6;

function scinanaISkrecana(q: number, t: number) {
  const skrecajace: Obciazenie = { id: 't', nazwa: 't', dzialanie: 'G', rodzaj: 'skrecajace_liniowe', x1: 0, x2: L, t1: t, t2: t };

  const w = analizuj(swobodna(L, [liniowe('g', 'G', q, 0, L), skrecajace], (p) => {
    p.materialy.beton = 'C30/37';
    p.zbrojenie.otulina = 30;
    p.parametry.cotTheta = COT;
  }));

  if (!w.ok) {
    throw new Error('Belka ma się policzyć.');
  }

  const warunek = w.analiza.sprawdzenia.find(({ id }) => id === 'scinanieISkrecanie')!;

  expect(warunek.x, 'decyduje przekrój przy podporze').toBe(0);

  const V = (x: number): number => GAMMA_G * q * (L / 2 - x);

  return {
    kroki: new Map(sladObliczen(w, 'scinanieISkrecanie').map(({ symbol, wynik }) => [symbol, wynik])),
    wLicu: V(OS_LICO_M),
    zaD: V(OS_LICO_M + D_M),
    T: (GAMMA_G * t * L) / 2,
    VRdmax: w.analiza.nosnosci.VRdmax[0]!,
    VRdc: w.analiza.nosnosci.VRdc[0]!,
    VRds: w.analiza.nosnosci.VRds[0]!,
  };
}

const krok = ({ kroki }: ReturnType<typeof scinanaISkrecana>, nazwa: string): number => kroki.get(String.raw`\eta_{${nazwa}}`)!;

describe.each([[40, 8], [55, 5], [10, 12]])('q = %i kN/m i t = %i kNm/m naraz', (q, t) => {
  const b = scinanaISkrecana(q, t);

  it('krzyżulce ściskają obie siły, więc wykorzystania się dodają, 6.3.2(4), wzór (6.29), ze ścinaniem w licu podpory, 6.2.1(8)', () => {
    expect(krok(b, 'beton')).toBeCloseTo(b.T / T_RD_MAX + b.wLicu / b.VRdmax, 6);
  });

  it('ramię strzemienia niesie obie siły przy tym samym kącie, 6.3.2(2), ze ścinaniem w odległości d od lica', () => {
    expect(krok(b, 'strzemiona')).toBeCloseTo(b.T / T_RD_SW + b.zaD / b.VRds, 6);
  });

  it('beton bez rys też obciążają obie siły naraz, 6.3.2(5), wzór (6.31)', () => {
    expect(Math.abs(krok(b, 'rysa') / (b.T / T_RD_C + b.zaD / b.VRdc) - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
  });
});

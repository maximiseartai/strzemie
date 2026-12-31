import { describe, expect, it } from 'vitest';

import { drugiRzadBoczny, momentKrytyczny, sztywnoscBoczna } from '../src/sgn/statecznosc.ts';

import { liniowe, policz, swobodna } from './pomoc.ts';

const [B, H, L] = [200, 1000, 20_000];

const E_CM = 33_000;

const DOKLADNOSC_TABLICY_3_1 = 0.02;

const { model } = policz(swobodna(L / 1000, [liniowe('g', 'G', 5, 0, L / 1000)], (p) => {
  p.przekroj = { ksztalt: 'prostokat', b: B, h: H };
  p.materialy.beton = 'C30/37';
}));

const X = 300;

const s = sztywnoscBoczna(model, X, 'dol');

describe('przechylenie belki na bok', () => {
  it('na zginanie w bok pracuje tylko strefa ściskana, z modułem E_cm/1,2, 5.8.6(3)', () => {
    expect(Math.abs(s.EIz / ((E_CM / 1.2) * ((X * B ** 3) / 12)) - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
    expect(sztywnoscBoczna(model, 2 * X, 'dol').EIz / s.EIz).toBeCloseTo(2, 9);
  });

  it('moment krytyczny, 5.9(1): obciążenie w środku ścinania daje klasyczny wzór, na górze szkodzi, a zawieszone od dołu pomaga tyle samo razy', () => {
    const wSrodku = momentKrytyczny(s, L, 0);

    expect(wSrodku / ((Math.PI / L) * Math.sqrt(s.EIz * s.GIt))).toBeCloseTo(1.13, 1);

    const [naGorze, odDolu] = [H / 2, -H / 2].map((zg) => momentKrytyczny(s, L, zg) / wSrodku) as [number, number];

    expect(naGorze).toBeLessThan(1);
    expect(naGorze * odDolu).toBeCloseTo(1, 9);
  });

  it('wstępne wygięcie to 1/300 całej długości belki, a nie odległości między stężeniami, 5.9(2)', () => {
    const MEd = 0.3 * momentKrytyczny(s, L, 0);

    const { T } = drugiRzadBoczny(s, MEd, L / 2, L, 0);

    const Mcr = momentKrytyczny(s, L / 2, 0);

    const q = (8 * MEd) / (L / 2) ** 2;

    expect(T).toBeCloseTo((q * (L / 300) * (L / 2)) / Math.PI / (1 - (MEd / Mcr) ** 2), 3);
  });

  it('skręcanie oddane podporze, 5.9(4), to połowa momentu obciążenia na wygiętej osi, policzona całkowaniem', () => {
    const MEd = 1e6;

    const [n, e0, q] = [2000, L / 300, (8 * MEd) / L ** 2];

    const doPodpory = Array.from({ length: n }, (_, i) => q * e0 * Math.sin((Math.PI * (i + 0.5)) / (2 * n)) * (L / 2 / n)).reduce((a, b) => a + b, 0);

    expect(Math.abs(drugiRzadBoczny(s, MEd, L, L, 0).T / doPodpory - 1)).toBeLessThan(1e-3);
  });

  it('przy momencie krytycznym belka traci stateczność, a tuż pod nim drugi rząd rośnie bez granic, 5.9(1)', () => {
    const Mcr = momentKrytyczny(s, L, 0);

    expect(drugiRzadBoczny(s, Mcr, L, L, 0).wzmocnienie).toBe(Infinity);
    expect(drugiRzadBoczny(s, 0.999 * Mcr, L, L, 0).wzmocnienie).toBeGreaterThan(400);
    expect(drugiRzadBoczny(s, 0.5 * Mcr, L, L, 0).wzmocnienie).toBeCloseTo(4 / 3, 9);
  });
});

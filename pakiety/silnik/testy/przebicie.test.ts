import { describe, expect, it } from 'vitest';
import { BETA, nosnoscBetonu, obwodBezPretow, obwodKrytyczny, potrzebneAswMm2, type OtworWPlycie, type PoleObciazenia, type RzutPlyty } from '../src/przebicie/index.ts';
import type { PunktRzutu } from '../src/stopa/pole.ts';
import { losowe } from './pomoc.ts';

const prostokat = ([x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number]): PunktRzutu[] => [{ L: x0, B: y0 }, { L: x1, B: y0 }, { L: x1, B: y1 }, { L: x0, B: y1 }];

const DUZA = prostokat([0, 12], [0, 10]);

const BRYTYJSKI = { fck: 30, fcd: 20, gammaC: 1.5 } as const;

const PODRECZNIK_LINKSTUD = 'https://linkstudpsr.com/uploads/downloads/linkstud-PSR-Design-Manual-ltd-EC2-v3.2sm__1010221116.pdf';

const PODRECZNIK_MAXFRANK = 'https://www.maxfrank.com/wAssets/docs/service/Shearail-Software/Shearail-punching-shear-reinforcement-EC2-design-manual-SO-GBGB.pdf';

interface Przyklad {
  readonly nazwa: string;
  readonly zrodlo: string;
  readonly pole: PoleObciazenia;
  readonly rzut: RzutPlyty;
  readonly d: number;
  readonly fck: number;
  readonly ro: number;
  readonly VEd: number;
  readonly beta: number;
  readonly u0: number;
  readonly u1: number;
  readonly vEd: number;
  readonly vRdc: number;
  readonly uOut: number;
}

const kwadrat = (srodek: PunktRzutu, bok: number): PoleObciazenia => ({ srodek, bok: { L: bok, B: bok }, promien: null });

const Z_WCIECIEM = [{ L: 0, B: 0 }, { L: 12, B: 0 }, { L: 12, B: 10 }, { L: -8, B: 10 }, { L: -8, B: 3 }, { L: 0, B: 3 }];

const PRZYKLADY: readonly Przyklad[] = [
  { nazwa: 'słup w środku', zrodlo: PODRECZNIK_MAXFRANK, pole: kwadrat({ L: 6, B: 5 }, 0.3), rzut: { obrys: DUZA, otwory: [] }, d: 254, fck: 30, ro: 0.00528, VEd: 900, beta: 1.15, u0: 1.2, u1: 4.392, vEd: 0.928, vRdc: 0.569, uOut: 7.164 },
  { nazwa: 'słup na krawędzi', zrodlo: PODRECZNIK_MAXFRANK, pole: kwadrat({ L: 0.15, B: 5 }, 0.3), rzut: { obrys: DUZA, otwory: [] }, d: 254, fck: 30, ro: 0.00528, VEd: 450, beta: 1.4, u0: 0.9, u1: 2.496, vEd: 0.994, vRdc: 0.569, uOut: 4.362 },
  { nazwa: 'słup w narożu', zrodlo: PODRECZNIK_MAXFRANK, pole: kwadrat({ L: 0.15, B: 0.15 }, 0.3), rzut: { obrys: DUZA, otwory: [] }, d: 229, fck: 30, ro: 0.00586, VEd: 215, beta: 1.5, u0: 0.6, u1: 1.32, vEd: 1.067, vRdc: 0.604, uOut: 2.3316 },
  { nazwa: 'naroże wklęsłe', zrodlo: PODRECZNIK_LINKSTUD, pole: kwadrat({ L: 0.2, B: 3.2 }, 0.4), rzut: { obrys: Z_WCIECIEM, otwory: [] }, d: 305, fck: 40, ro: 0.00589, VEd: 1100, beta: 1.275, u0: 1.6, u1: 4.4746, vEd: 1.028, vRdc: 0.623, uOut: 7.3863 },
  { nazwa: 'słup okrągły 0,9 m od krawędzi, otwór obok', zrodlo: PODRECZNIK_LINKSTUD, pole: { srodek: { L: 0.9, B: 5 }, bok: { L: 0.3, B: 0.3 }, promien: 0.15 }, rzut: { obrys: DUZA, otwory: [{ id: 'o', rodzaj: 'wielokat', naroza: prostokat([1.4, 1.5], [4.9, 5.1]) }] }, d: 254, fck: 30, ro: 0.00528, VEd: 610, beta: 1.188, u0: 0.8833, u1: 3.6057, vEd: 0.791, vRdc: 0.569, uOut: 5.015 },
];

describe('obwód i naprężenia zgadzają się z podręcznikami do 6.4', () => {
  it.each(PRZYKLADY)('$nazwa: 6.4.2, 6.4.3(3) i 6.4.4(1)', ({ pole, rzut, d, fck, ro, VEd, beta, u1, vEd, vRdc, uOut }) => {
    const o = obwodKrytyczny(pole, rzut, { a: (2 * d) / 1e3, d: d / 1e3 });
    const beton = nosnoscBetonu({ ...BRYTYJSKI, fck, fcd: fck / 1.5 }, { d, ro });

    expect(o.u).toBeCloseTo(u1, 2);
    expect((beta * VEd) / (o.u * d)).toBeCloseTo(vEd, 2);
    expect(beton.vRdc).toBeCloseTo(vRdc, 2);
    expect(obwodBezPretow({ d }, { VEd, beta, vRdc: beton.vRdc })).toBeCloseTo(uOut, 1);
  });

  it.each(PRZYKLADY.filter(({ pole }) => pole.promien === null))('$nazwa: obwód przy licu, 6.4.5(3)', ({ pole, rzut, d, u0 }) => {
    expect(obwodKrytyczny(pole, rzut, { a: (2 * d) / 1e3, d: d / 1e3 }).przyLicu).toBeCloseTo(u0, 3);
  });

  it('pręty na jednym obwodzie według (6.52): 7 szyn po 69,9 mm²', () => {
    expect(potrzebneAswMm2({ d: 254, fywd: 434.8 }, { vEd: 0.791, vRdc: 0.569, u1: 3.6057, srMm: 175 }) / 7).toBeCloseTo(69.9, 0);
  });

  it('β z rys. 6.21N zależy od położenia słupa', () => {
    const polozenia = PRZYKLADY.slice(0, 3).map(({ pole, rzut, d }) => obwodKrytyczny(pole, rzut, { a: (2 * d) / 1e3, d: d / 1e3 }).polozenie);

    expect(polozenia.map((p) => BETA[p])).toEqual([1.15, 1.4, 1.5]);
  });
});

const ZASIEG = { a: 0.4, d: 0.2 } as const;

const obroc = (kat: number) => ({ L, B }: PunktRzutu): PunktRzutu => ({ L: L * Math.cos(kat) - B * Math.sin(kat), B: L * Math.sin(kat) + B * Math.cos(kat) });

const kolo = (id: string, srodek: PunktRzutu, promien: number): OtworWPlycie => ({ id, rodzaj: 'kolo', srodek, promien });

describe('własności obwodu na losowych płytach', () => {
  it('okrągły słup: obrót płyty razem ze słupem nie zmienia obwodu', () => {
    const r = losowe(64);

    for (let i = 0; i < 60; i++) {
      const [srodek, kat] = [{ L: r.miedzy(0.2, 6), B: r.miedzy(0.2, 5) }, r.miedzy(0, 6.28)];
      const otwor = kolo('o', { L: srodek.L + r.miedzy(0.5, 1.5), B: srodek.B + r.miedzy(-1, 1) }, 0.15);
      const pole = { srodek, bok: { L: 0.3, B: 0.3 }, promien: 0.15 };
      const obrocony = obwodKrytyczny({ ...pole, srodek: obroc(kat)(srodek) }, { obrys: DUZA.map(obroc(kat)), otwory: [kolo('o', obroc(kat)(otwor.rodzaj === 'kolo' ? otwor.srodek : srodek), 0.15)] }, ZASIEG);

      expect(obrocony.u, `przypadek ${i}`).toBeCloseTo(obwodKrytyczny(pole, { obrys: DUZA, otwory: [otwor] }, ZASIEG).u, 6);
    }
  });

  it('otwór i krawędź nigdy nie wydłużają obwodu, a obwód nigdy nie jest dłuższy niż pełny', () => {
    const r = losowe(65);

    for (let i = 0; i < 200; i++) {
      const pole = kwadrat({ L: r.miedzy(0.15, 11.85), B: r.miedzy(0.15, 9.85) }, 0.3);
      const pelny = 4 * 0.3 + 2 * Math.PI * ZASIEG.a;
      const bez = obwodKrytyczny(pole, { obrys: DUZA, otwory: [] }, ZASIEG);
      const zOtworem = obwodKrytyczny(pole, { obrys: DUZA, otwory: [kolo('o', { L: pole.srodek.L + r.miedzy(0.35, 1.5), B: pole.srodek.B + r.miedzy(-0.8, 0.8) }, r.miedzy(0.05, 0.2))] }, ZASIEG);

      expect(bez.u, `słup ${i}`).toBeLessThanOrEqual(pelny + 1e-9);
      expect(zOtworem.u, `słup ${i} z otworem`).toBeLessThanOrEqual(bez.u + 1e-9);
      expect(zOtworem.u).toBeGreaterThan(0);
    }
  });

  it('otwór dalej niż 6d od słupa nie liczy się, 6.4.2(3)', () => {
    const pole = kwadrat({ L: 6, B: 5 }, 0.3);
    const u = (odLica: number) => obwodKrytyczny(pole, { obrys: DUZA, otwory: [kolo('o', { L: 6 + 0.15 + odLica + 0.1, B: 5 }, 0.1)] }, ZASIEG).u;

    expect(u(1.19)).toBeLessThan(u(1.21));
    expect(u(1.21)).toBeCloseTo(4 * 0.3 + 2 * Math.PI * ZASIEG.a, 9);
  });
});

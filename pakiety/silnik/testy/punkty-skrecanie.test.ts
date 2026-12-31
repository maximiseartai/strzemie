import { describe, expect, it } from 'vitest';

import type { Krok } from '../src/index.ts';
import { nosnoscSkrecania, podzialPretow } from '../src/sgn/skrecanie.ts';
import { fcd, fctd, fyd, fywd } from '../src/sgn/wspolne.ts';

import { liniowe, policz, swobodna } from './pomoc.ts';

const [B, H] = [300, 500];

const F_CD = 30 / 1.4;

const F_CTD = 2 / 1.4;

const F_YD = 500 / 1.15;

const NI = 0.6 * (1 - 30 / 250);

const RAMIE_FI8_MM2 = (Math.PI * 8 ** 2) / 4;

const PRETY_4FI20_MM2 = 4 * ((Math.PI * 20 ** 2) / 4);

const DOKLADNOSC_TABLICY_3_1 = 0.02;

function belka(otulina: number) {
  const { model } = policz(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => {
    p.materialy.beton = 'C30/37';
    p.zbrojenie.otulina = otulina;
  }));

  return { model, sekcja: model.sekcje[0]! };
}

function rura(tef: number) {
  const [bk, hk] = [B - tef, H - tef];

  return { tef, Ak: bk * hk, uk: 2 * (bk + hk) };
}

const RURY = [
  ['gruba otulina: ścianka to dwie odległości do osi prętów', 40, rura(2 * (40 + 8 + 10))],
  ['cienka otulina: ścianka to A/u', 25, rura((B * H) / (2 * (B + H)))],
] as const;

const OD_KRAWEDZI_DO_OSI_PRETA = 25 + 8 + 10;

const kNm = (Nmm: number): number => Nmm / 1e6;

describe('wytrzymałości obliczeniowe z załącznikiem krajowym', () => {
  const { model } = belka(30);

  it('beton na ściskanie i rozciąganie, 3.1.6: C30/37 przy γ_C = 1,4 i współczynnikach α równych 1', () => {
    expect(fcd(model)).toBeCloseTo(F_CD, 9);
    expect(Math.abs(fctd(model) / F_CTD - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
  });

  it('stal prętów i strzemion, 3.2.7: górna gałąź pozioma, więc bez wzmocnienia', () => {
    expect([fyd(model), fywd(model)]).toEqual([expect.closeTo(F_YD, 9), expect.closeTo(F_YD, 9)]);
  });
});

describe.each(RURY)('skręcanie prostokąta 300 × 500, %s', (_, otulina, { tef, Ak, uk }) => {
  const { model, sekcja } = belka(otulina);

  it('zastępcza rura, 6.3.2(1), a jej obwód u_k do 6.3.2(3)', () => {
    const n = nosnoscSkrecania(model, sekcja, 1);

    expect([n.tef, n.Ak, n.uk]).toEqual([expect.closeTo(tef, 6), expect.closeTo(Ak, 3), expect.closeTo(uk, 6)]);
  });

  it.each([1, 1.5, 2])('krzyżulce przy cot θ = %f, 6.3.2(4), wzór (6.30)', (cot) => {
    const teta = Math.atan(1 / cot);

    expect(nosnoscSkrecania(model, sekcja, cot).TRdmax).toBeCloseTo(kNm(2 * NI * F_CD * Ak * tef * Math.sin(teta) * Math.cos(teta)), 6);
  });

  it.each([1, 1.5, 2])('strzemiona przy cot θ = %f, 6.3.2(2): przepływ T/(2A_k) z (6.26) i (6.27) niesie jedno ramię', (cot) => {
    expect(nosnoscSkrecania(model, sekcja, cot).TRdsStrzemiona).toBeCloseTo(kNm(2 * Ak * (RAMIE_FI8_MM2 / 150) * F_YD * cot), 6);
  });

  it.each([1, 1.5, 2])('pręty podłużne przy cot θ = %f, 6.3.2(3), wzór (6.28)', (cot) => {
    expect(nosnoscSkrecania(model, sekcja, cot).TRdsPodluzne).toBeCloseTo(kNm((2 * PRETY_4FI20_MM2 * F_YD * 2 * Ak) / (uk * cot)), 6);
  });

  it('moment rysujący, 6.3.2(5): naprężenie styczne w rurze równe f_ctd', () => {
    expect(Math.abs(nosnoscSkrecania(model, sekcja, 1).TRdc / kNm(2 * Ak * tef * F_CTD) - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
  });

  it('pas rozciągany dostaje pręty na skręcanie dodatkowo, a w ściskanym siła ściskająca je zmniejsza aż do zera, 6.3.2(3)', () => {
    const [TEd, cotTheta, z] = [30, 1.5, 400];

    const skrecanie = (MEd: number): number => podzialPretow(model, sekcja, 'gora', { MEd, MPrzesuniety: MEd, MRd: 200, zSciskania: z, TEd, cotTheta }).skrecanie;

    const polowaSily = (TEd * 1e6 * uk * cotTheta) / (2 * Ak) / 2;

    expect(skrecanie(100)).toBeCloseTo(polowaSily / F_YD, 6);
    expect(skrecanie(-20)).toBeCloseTo((polowaSily - 20e6 / z) / F_YD, 6);
    expect(skrecanie(-1.01 * kNm(polowaSily * z))).toBe(0);
  });

  it('ze ścinania pas dostaje dodatek na moment przesunięty, 6.2.3(7)', () => {
    const { calkowite, zginanie, scinanie } = podzialPretow(model, sekcja, 'dol', { MEd: 100, MPrzesuniety: 130, MRd: 200, zSciskania: 0, TEd: 0, cotTheta: 1 });

    expect([calkowite, zginanie, scinanie]).toEqual([expect.closeTo(PRETY_4FI20_MM2, 6), expect.closeTo(0.5 * PRETY_4FI20_MM2, 6), expect.closeTo(0.15 * PRETY_4FI20_MM2, 6)]);
  });
});

const saintVenant = (a: number, b: number): number => {
  const [mniejszy, wiekszy] = [Math.min(a, b), Math.max(a, b)];

  const szereg = [1, 3, 5, 7, 9].reduce((s, k) => s + Math.tanh((k * Math.PI * wiekszy) / (2 * mniejszy)) / k ** 5, 0);

  return wiekszy * mniejszy ** 3 * (1 / 3 - (64 * mniejszy * szereg) / (Math.PI ** 5 * wiekszy));
};

describe('przekrój teowy dzielony na prostokąty', () => {
  const srodnik = { b: 300, h: 600 };

  const polka = { b: 150, h: 900 };

  const { model } = policz(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => {
    p.przekroj = { ksztalt: 'teowy', bw: srodnik.b, h: srodnik.h, bf: polka.h, hf: polka.b, polka: 'gora' };
    p.zbrojenie.polki = { srednica: 8, rozstaw: 150, zamkniete: true };
  }));

  const slad: Krok[] = [];

  const n = nosnoscSkrecania(model, model.sekcje[0]!, 1, slad);

  it('nośność całości to najmocniejszy z podziałów, 6.3.1(3), i nie jest mniejsza niż samego środnika', () => {
    const warianty = slad.find(({ symbol }) => symbol === 'T_{Rd,45}');

    expect(warianty?.punkt).toContain('6.3.1(3)');

    const samSrodnik = model.geometria.rury(OD_KRAWEDZI_DO_OSI_PRETA)[0]!.rury[0]!;

    expect(n.TRdmax).toBeGreaterThanOrEqual(kNm(2 * NI * F_CD * samSrodnik.Ak * samSrodnik.tef * 0.5) * (1 - 1e-9));
  });

  it('udziały części są proporcjonalne do sztywności niezarysowanych i dają razem całość, 6.3.1(4)', () => {
    expect(n.udzialy.reduce((s, u) => s + u, 0)).toBeCloseTo(1, 12);

    const J = n.rury.map(({ b, h }) => saintVenant(b, h));

    const razem = J.reduce((s, v) => s + v, 0);

    n.udzialy.forEach((udzial, i) => expect(Math.abs(udzial / (J[i]! / razem) - 1)).toBeLessThan(0.02));
  });
});
